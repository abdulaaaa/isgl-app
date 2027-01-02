# Masjidal API — observed behaviour

Source of truth for the parser. Docs: https://help.masjidal.com/knowledge-base/prayer-times-api/
Probed once on 2026-12-23 with ISGL's server key (`functions/scripts/probe.sh`), range 2026-12-01 → 2026-12-31.
Fixtures: `functions/test/fixtures/masjidal-2026-12.json` (month), `masjidal-2026-12-23.json` (one day, derived — no second call).

## Request

`GET https://api.masjidal.com/timings?start_date=YYYY-MM-DD&end_date=YYYY-MM-DD`
Headers: `Accept: application/vnd.masjidal.com.v1+json`, `x-api-key: msj_sk_…` (secret, server only).
A 31-day range returned HTTP 200, 11 KB. No rate-limit headers were returned.

The docs (read 2027-01-02) say to call once a day, and that requests that "repeat the same dates, ask for more days than needed, or arrive too often are blocked automatically". They give no number. ISGL wants changes the same day, so we call six times a day, ask for two days in the daytime, and stop until night if a request is refused. Masjidal hasn't confirmed that six is fine; ask masjidsupport@masjidal.com before going higher. Their website widget reads the same address from each visitor's browser with a separate website key (`msj_pk_…`).

The nightly sync got HTTP 400 on 2026-12-25 for 2026-12-25 → 2027-01-31 (38 days, two months). Ranges inside December worked. The docs state no maximum, and the reason wasn't logged at the time, so we never ask across months.

## Response

```jsonc
{
  "message": "Timings fetched successfully",
  "data": {
    "masjid": "ISGL",
    "timezone": "America/Indiana/Indianapolis",   // IANA zone — use it, don't hardcode
    "from_date": "2026-12-01", "to_date": "2026-12-31", "total_days": 31,
    "timings": [{
      "date": "Tuesday, Dec 1, 2026",              // human string; parse "MMM d, yyyy" after the comma
      "hijri_date": "21, 1448",                    // "<day>, <year>"
      "hijri_month": "Jumada al-Thani",            // month name, separate field
      "salah":  { "fajr", "sunrise", "zuhr", "asr", "maghrib", "isha" },          // Athan, "h:mm AM"
      "iqamah": { "fajr", "zuhr", "asr", "maghrib", "isha", "jummah1", "jummah2", "jummah3" }
    }]
  }
}
```

## Facts the app relies on

- **Times** are 12-hour wall-clock strings in `data.timezone`, with no date and no offset. We resolve them to instants per day (see [time handling](architecture.md#time-handling)).
- **Dhuhr** is called `zuhr`.
- **Jumu'ah**: up to 3 congregations in `iqamah.jummah1..3`. `"N/A"` means that congregation doesn't exist. The values appear on **every** day (they are the current Jumu'ah schedule) and only apply on Fridays. There is **one time per congregation** and no separate khutbah time, so the app labels it "Jumu'ah" and never invents a khutbah time. Dhuhr Iqamah is a separate value and is kept as-is (Dec 2026: Dhuhr Iqamah 1:30 PM vs Jumu'ah 12:45 PM / 1:30 PM).
- **Hijri** comes from the masjid (e.g. Dec 23 2026 = 14 Rajab 1448). It wins over our calculation wherever it exists; ours is used only for dates outside published data, and is labelled "calculated". The Hijri adjustment in Settings then moves either one.
- **Iqamah changes** happen mid-month (Fajr Iqamah 7:05 → 7:15 AM on Dec 15). Maghrib Iqamah tracks Maghrib + 10 min.
- **Not provided:** Duha, Islamic midnight, last third, solar noon → computed by the app.

## Unknowns (handle defensively)

- Error bodies and the status code when we are rate-limited: treat any non-200, or a body that fails zod, as a failed sync and keep the old data.
- Whether future months are published far ahead. The function asks for up to three months ahead, one a week, and keeps only their Athan times; days missing from the response count as unpublished.
- Whether `"N/A"` can show up for the five daily prayers: the schema allows `null` and the UI shows "—" instead of a time.
