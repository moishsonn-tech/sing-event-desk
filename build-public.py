#!/usr/bin/env python3
"""Build the public test site (index.html) from the private app source.

private/sing-ops.html holds the real venue contacts and internal notes. It is never
committed. This script copies it to index.html with venue contact names, emails and
phone numbers removed, internal-only notes cleaned, and a standalone page wrapper
(charset, viewport, noindex). Team members restore their real data from a backup file.
"""
import json, pathlib, re, sys

ROOT = pathlib.Path(__file__).resolve().parent
src = (ROOT / "private" / "sing-ops.html").read_text()

start = src.index("venues:[") + len("venues:")
venues, end = json.JSONDecoder().raw_decode(src, start)

NOTE_FIXES = [
    (r"\s*Address and phone from public site, same Rockleigh ASP books shows at", ""),
    (r"\s*Address from ASP's venue list;", ""),
    (r"\s*ASP also has a World of Blue gig[^\"]*", ""),
    (r"Don't believe a word the guy says\.", ""),
    (r" per Moshe", ""),
    (r" by Moshe", ""),
]
for v in venues:
    for k, label in (("ct", "Hidden on the test site (Team > Restore your backup)"), ("em", "Hidden"), ("ph", "Hidden")):
        v[k] = label
    for k, val in list(v.items()):
        if isinstance(val, str):
            for pat, rep in NOTE_FIXES:
                val = re.sub(pat, rep, val)
            v[k] = val.strip()

body = src[:start] + json.dumps(venues, ensure_ascii=False) + src[end:]

# Sanity: no venue email addresses or phone numbers left from the private sheet.
priv = json.JSONDecoder().raw_decode(src, start)[0]
leaks = [x for v in priv for x in re.split(r"[;/]", v.get("em", "") + ";" + v.get("ph", ""))
         if "@" in x.strip() and x.strip() in body]
if leaks:
    sys.exit(f"Contact details still present: {leaks}")
for word in ("ASP", "believe a word"):
    if re.search(r'"(other|st|li)": "[^"]*' + word, body):
        sys.exit(f"Internal note still present: {word}")

page = (
    '<!doctype html><html lang="en"><head><meta charset="utf-8">'
    '<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">'
    '<meta name="robots" content="noindex,nofollow">'
    '<meta name="referrer" content="no-referrer">'
    '<meta name="theme-color" content="#06142b">'
    '<meta name="apple-mobile-web-app-capable" content="yes">'
    '<meta name="mobile-web-app-capable" content="yes">'
    '<meta name="apple-mobile-web-app-title" content="SING Desk">'
    '<meta name="apple-mobile-web-app-status-bar-style" content="black">'
    '<link rel="manifest" href="manifest.webmanifest">'
    '<link rel="apple-touch-icon" href="icons/apple-touch-icon.png">'
    '<link rel="icon" type="image/png" sizes="32x32" href="icons/favicon-32.png">'
    "<style>html,body{margin:0}img{max-width:100%}[hidden]{display:none!important}</style>"
    "</head><body>\n" + body + "\n</body></html>\n"
)
(ROOT / "index.html").write_text(page)
print(f"index.html written: {len(venues)} venues, contacts removed")
