#!/usr/bin/env bash
# One-off Masjidal probe: makes ONE request and saves the raw response.
# Usage: bash functions/scripts/probe.sh START END OUTFILE
# Reads MASJIDAL_SERVER_KEY from functions/.secret.local; the key is passed to curl
# via a header file so it never appears in argv or output.
set -euo pipefail
here="$(cd "$(dirname "$0")/.." && pwd)"
start="$1"; end="$2"; out="$3"
curl -sS -G "https://api.masjidal.com/timings" \
  --data-urlencode "start_date=$start" --data-urlencode "end_date=$end" \
  -H "Accept: application/vnd.masjidal.com.v1+json" \
  -H @<(sed -n 's/^MASJIDAL_SERVER_KEY=/x-api-key: /p' "$here/.secret.local") \
  -D "$out.headers" -o "$out" -w 'HTTP %{http_code}, %{size_download} bytes\n'
