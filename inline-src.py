#!/usr/bin/env python3
"""src/*.js is the single source for the app's code blocks. This copies them into private/sing-ops.html
between the /*@live-start*/../*@live-end*/ and /*@feat-start*/../*@feat-end*/ markers.
Run it before build-public.py (edit the files in src/, never the copies in the HTML)."""
import pathlib
R=pathlib.Path(__file__).resolve().parent
p=R/'private/sing-ops.html';h=p.read_text()
def put(h,name,body):
    a=h.index('/*@'+name+'-start*/')+len('/*@'+name+'-start*/');b=h.index('/*@'+name+'-end*/')
    return h[:a]+'\n'+body.strip()+'\n'+h[b:]
h=put(h,'live',(R/'src/live.js').read_text())
h=put(h,'feat','\n'.join((R/'src'/f).read_text().rstrip() for f in ('billing.js','finance.js','board.js','process.js')))
p.write_text(h);print('inlined src/*.js into private/sing-ops.html')
