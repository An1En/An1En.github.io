#!/usr/bin/env python3
"""Refresh the HTB telemetry feed used by the portfolio.

The numbers come from the public profile site at profile.hackthebox.com.
No account token is used, stored, or sent: everything here is already
public on the profile page.

Usage:
    python scripts/fetch_htb.py [--dry-run] [--base URL]
"""

from __future__ import annotations

import argparse
import datetime as dt
import json
import os
import sys
import time
import urllib.error
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
FEED_PATH = ROOT / "assets" / "data" / "htb-profile.json"

PROFILE_ID = "019cfb0e-4078-7246-87bb-feace4b36378"
PROFILE_URL = f"https://profile.hackthebox.com/profile/{PROFILE_ID}"
DEFAULT_BASE = "https://profile.hackthebox.com"
DEFAULT_UA = (
    "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 "
    "(KHTML, like Gecko) Chrome/150.0.0.0 Safari/537.36"
)
USER_AGENT = os.environ.get("HTB_USER_AGENT", "").strip() or DEFAULT_UA
TIMEOUT = 30
RETRY_CODES = (429, 500, 502, 503, 504)


class FetchError(Exception):
    """A public HTB endpoint could not be read safely."""


def _retry_delay(exc: urllib.error.HTTPError, attempt: int) -> int:
    retry_after = exc.headers.get("Retry-After") if exc.headers else None
    if retry_after and retry_after.isdigit():
        return max(1, min(120, int(retry_after)))
    return min(60, 5 * (2**attempt))


def get_json(base: str, path: str, attempts: int = 4) -> dict:
    url = f"{base.rstrip('/')}/{path.lstrip('/')}"
    headers = {
        "Accept": "application/json",
        "Accept-Language": "en-US,en;q=0.9",
        "Referer": PROFILE_URL,
        "User-Agent": USER_AGENT,
    }

    for attempt in range(attempts):
        try:
            request = urllib.request.Request(url, headers=headers)
            with urllib.request.urlopen(request, timeout=TIMEOUT) as response:
                body = response.read().decode("utf-8")
            return json.loads(body)
        except urllib.error.HTTPError as exc:
            if exc.code in RETRY_CODES and attempt < attempts - 1:
                delay = _retry_delay(exc, attempt)
                print(
                    f"  {path} -> HTTP {exc.code}; retrying in {delay}s",
                    file=sys.stderr,
                )
                time.sleep(delay)
                continue
            if exc.code == 403:
                raise FetchError(
                    f"{path} -> HTTP 403 (Cloudflare blocked the request; "
                    "try again later or set HTB_USER_AGENT)"
                ) from None
            raise FetchError(f"{path} -> HTTP {exc.code}") from None
        except urllib.error.URLError as exc:
            if attempt < attempts - 1:
                delay = 5 * (attempt + 1)
                print(
                    f"  {path} -> {exc.reason}; retrying in {delay}s",
                    file=sys.stderr,
                )
                time.sleep(delay)
                continue
            raise FetchError(f"{path} -> {exc.reason}") from None
        except json.JSONDecodeError:
            raise FetchError(f"{path} -> response was not JSON") from None

    raise FetchError(f"{path} -> failed after {attempts} attempts")


def fetch_all(base: str) -> tuple[dict, dict, dict, list[dict]]:
    profile_payload = get_json(base, f"/api/v1/public/profile/{PROFILE_ID}")
    profile = profile_payload.get("data")
    if not isinstance(profile, dict) or not profile.get("account_id"):
        raise FetchError("public profile did not include an account id")

    account_id = str(profile["account_id"])
    experience = get_json(base, f"/api/experience/v1/account/{account_id}")
    matrix = get_json(base, f"/api/v1/public/profile/{PROFILE_ID}/matrix")
    badges_payload = get_json(base, f"/api/v1/public/profile/{PROFILE_ID}/badges/top")
    badges = badges_payload.get("data")
    if not isinstance(badges, list):
        raise FetchError("badges endpoint did not return a list")

    return profile, experience, matrix, badges


def _as_int(value: object, field: str) -> int:
    try:
        return int(value)  # type: ignore[arg-type]
    except (TypeError, ValueError):
        raise FetchError(f"{field} was not an integer") from None


def _week_label(start_at: str, end_at: str) -> str:
    start = dt.date.fromisoformat(start_at[:10])
    end = dt.date.fromisoformat(end_at[:10])
    return f"{start.strftime('%b')} {start.day} - {end.strftime('%b')} {end.day}"


def build_weekly_series(matrix: dict, today: dt.date) -> list[dict]:
    months = matrix.get("months")
    if not isinstance(months, list):
        raise FetchError("matrix did not include monthly data")

    by_start: dict[str, dict] = {}
    for month in months:
        if not isinstance(month, dict):
            continue
        for week in month.get("weeks") or []:
            if not isinstance(week, dict) or week.get("is_placeholder"):
                continue
            start_at = week.get("start_at")
            end_at = week.get("end_at")
            if not start_at or not end_at:
                continue
            by_start[str(start_at)] = week

    ordered = sorted(by_start.values(), key=lambda week: str(week["start_at"]))
    if not ordered:
        raise FetchError("matrix did not include any dated weeks")

    first_active = next(
        (index for index, week in enumerate(ordered) if _as_int(week.get("xp_earned"), "weekly xp") > 0),
        None,
    )
    # Skip the quiet months before the first XP so the chart starts with real activity.
    active = ordered[first_active:] if first_active is not None else ordered[-8:]

    series = []
    for week in active:
        start_at = str(week["start_at"])
        if dt.date.fromisoformat(start_at[:10]) > today:
            continue
        series.append(
            {
                "label": _week_label(start_at, str(week["end_at"])),
                "xp": _as_int(week.get("xp_earned"), "weekly xp"),
            }
        )

    if not series:
        raise FetchError("matrix produced an empty weekly series")

    total_xp = _as_int(matrix.get("period_total_xp", matrix.get("total_xp")), "period xp")
    if total_xp > 0 and sum(item["xp"] for item in series) != total_xp:
        raise FetchError("weekly XP sum does not match the period total")

    return series


def build_feed(
    profile: dict,
    experience: dict,
    matrix: dict,
    badges: list[dict],
    previous: dict,
    today: dt.date,
) -> dict | None:
    level = _as_int(experience.get("level"), "level")
    level_xp = _as_int(experience.get("levelExperiencePoints"), "level XP")
    until_next = _as_int(experience.get("experienceUntilNextLevel"), "XP until next level")
    level_target = level_xp + until_next

    total_xp = _as_int(matrix.get("total_xp", matrix.get("period_total_xp")), "total XP")
    weekly_avg = round(float(matrix.get("weekly_average_xp") or 0), 1)
    active_weeks = _as_int(matrix.get("weeks_active"), "active weeks")
    weekly = build_weekly_series(matrix, today)

    grade_number = str(experience.get("levelGrade") or "").strip()
    grade = (
        f"Grade {grade_number} / 3"
        if grade_number
        else previous.get("grade", "Grade 1 / 3")
    )

    badge_names = [
        str(badge["name"]).strip()
        for badge in badges
        if isinstance(badge, dict) and badge.get("name") and badge.get("awarded", True)
    ]

    country = profile.get("country") or {}
    feed = {
        "profileUrl": PROFILE_URL,
        "profileId": PROFILE_ID,
        "handle": f"@{profile.get('name') or previous.get('handle', '4n1En')}",
        "name": profile.get("full_name") or previous.get("name", "Anlen Jeban"),
        "country": country.get("name") or previous.get("country", "India"),
        "rank": experience.get("levelTitle") or previous.get("rank", "Master"),
        "grade": grade,
        "level": level,
        "levelXp": level_xp,
        "levelXpTarget": level_target,
        "yearlyXp": total_xp,
        "weeklyAvgXp": weekly_avg,
        "activeWeeks": active_weeks,
        "cptsStatus": previous.get("cptsStatus", "In progress"),
        "badges": badge_names,
        "weeklyXp": weekly,
    }

    comparable_previous = {
        key: value
        for key, value in previous.items()
        if key not in ("updatedAt", "checkedAt")
    }
    if comparable_previous == feed:
        return None

    feed["updatedAt"] = (
        dt.datetime.now(dt.timezone.utc).replace(microsecond=0).isoformat()
    )
    return feed


def main() -> int:
    parser = argparse.ArgumentParser(description="Refresh the public HTB telemetry feed.")
    parser.add_argument("--dry-run", action="store_true", help="print the feed without writing it")
    parser.add_argument(
        "--force",
        action="store_true",
        help="bump updatedAt even when the numbers are unchanged",
    )
    parser.add_argument("--base", default=DEFAULT_BASE, help="profile base URL")
    args = parser.parse_args()

    previous: dict = {}
    if FEED_PATH.exists():
        try:
            previous = json.loads(FEED_PATH.read_text(encoding="utf-8"))
        except json.JSONDecodeError:
            previous = {}

    try:
        profile, experience, matrix, badges = fetch_all(args.base)
        feed = build_feed(
            profile,
            experience,
            matrix,
            badges,
            previous,
            dt.datetime.now(dt.timezone.utc).date(),
        )
    except FetchError as exc:
        print(f"error: {exc}", file=sys.stderr)
        return 1

    if feed is None:
        if not args.force:
            print("HTB telemetry unchanged; leaving the feed as is.")
            return 0
        if not previous:
            print("error: --force needs an existing feed", file=sys.stderr)
            return 1
        feed = dict(previous)
        feed["updatedAt"] = (
            dt.datetime.now(dt.timezone.utc).replace(microsecond=0).isoformat()
        )
        print("HTB telemetry unchanged; refreshing the snapshot timestamp.")

    payload = json.dumps(feed, indent=2, ensure_ascii=False) + "\n"
    if args.dry_run:
        print(payload, end="")
        return 0

    temporary = FEED_PATH.with_name(FEED_PATH.name + ".tmp")
    temporary.write_text(payload, encoding="utf-8")
    os.replace(temporary, FEED_PATH)
    print(
        f"HTB telemetry updated: level {feed['level']}, "
        f"{feed['yearlyXp']:,} XP, {len(feed['weeklyXp'])} weeks."
    )
    return 0


if __name__ == "__main__":
    sys.exit(main())
