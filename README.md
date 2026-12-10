# An1En.github.io

Anlen Jeban — AD red team specialist. Writeups, evidence, and field notes.

## HTB telemetry

`assets/data/htb-profile.json` is refreshed hourly by
`.github/workflows/htb-telemetry.yml`. It reads the public profile API at
`profile.hackthebox.com`; no account token or repository secret is required.

Run it locally with:

```bash
python3 scripts/fetch_htb.py --dry-run   # preview
python3 scripts/fetch_htb.py             # write the feed
```
