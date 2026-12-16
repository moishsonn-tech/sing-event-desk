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

# LIVE build: when config.json exists ({"url": ..., "key": <anon public key>}), the page signs in
# against Supabase and loads every record from the database. No venues, prices, projects or contacts
# ship in the public HTML at all: the seed is emptied.
cfg_path = ROOT / "config.json"
LIVE = cfg_path.exists()
if LIVE:
    cfg = json.loads(cfg_path.read_text())
    assert cfg["url"].startswith("https://") and cfg["key"].count(".") == 2, "config.json needs url + anon key"
    assert "service_role" not in json.dumps(cfg) and '"role":"service_role"' not in cfg["key"], "never ship the service key"
    src = src.replace("const CFG={url:'',key:''};", "const CFG=" + json.dumps({"url": cfg["url"], "key": cfg["key"]}) + ";", 1)
    # Owner decision 2026-12-15: ship SING's real data in the page so the first sign-in loads it into
    # the empty database (loadAll). Set SING_EMPTY_SEED=1 to go back to an empty seed.
    import os
    if os.environ.get("SING_EMPTY_SEED") == "1":
        a0 = src.index("const SEED={"); a1 = src.index("]};", src.index("\nteam:", a0)) + 3
        src = src[:a0] + "const SEED={venues:[],vendors:[],templates:{},events:[],inbox:[],team:[]};" + src[a1:]
    src = src.replace("<script>", '<script src="https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.117.3/dist/umd/supabase.js" integrity="sha384-BWcjm9OdFth9TbhCxZPdm+gAOUMAzQy9nmTs12ioXdCcbVnJaPMn+fMUoQCLt60R" crossorigin="anonymous"></script>\n<script>', 1)

if not LIVE:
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

else:
    body = src
    assert "Don't believe" not in body, "internal remark in live build"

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
    '<link rel="manifest" href="manifest.webmanifest?v=2">'
    '<link rel="apple-touch-icon" href="icons/apple-touch-icon.png?v=2">'
    '<link rel="icon" type="image/png" sizes="32x32" href="icons/favicon-32.png?v=2">'
    "<style>html,body{margin:0}img{max-width:100%}[hidden]{display:none!important}</style>"
    "</head><body>\n" + body + "\n</body></html>\n"
)
(ROOT / "index.html").write_text(page)
print("index.html written: LIVE (sign-in, no data in page)" if LIVE else f"index.html written: {len(venues)} venues, contacts removed")
