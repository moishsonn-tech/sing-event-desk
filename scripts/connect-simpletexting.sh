#!/bin/bash
# Copy your SimpleTexting API token first (SimpleTexting > Settings > API), then run this.
# It reads the token from the clipboard, saves it as the server secret ST_API_KEY, and clears the clipboard.
# The token is never printed and never written to a file.
set -euo pipefail
REF=gjfqawtihiqbavwxcbgy
K="$(pbpaste | tr -d '[:space:]')"
if [ ${#K} -lt 20 ]; then echo "The clipboard doesn't look like an API token. Copy it from SimpleTexting and run this again."; exit 1; fi
cd "$(dirname "$0")/.."
supabase secrets set "ST_API_KEY=$K" --project-ref "$REF" >/dev/null
printf '' | pbcopy
echo "Saved. SimpleTexting token ends in ...${K: -4}. Clipboard cleared."
