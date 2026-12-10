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
python3 scripts/fetch_htb.py --force     # bump updatedAt without new numbers
```

The Action only commits when the numbers change, so `updatedAt` is the last
real data update, not the last time the job ran. Trigger the workflow manually
with `force` enabled to refresh the snapshot timestamp.
