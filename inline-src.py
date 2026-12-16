#!/usr/bin/env python3
"""Single source for the feature code: copies src/billing.js, src/finance.js, src/board.js into
private/sing-ops.html (between the Invoices marker and `const VIEWS={`). Run before build-public.py."""
import pathlib
R=pathlib.Path(__file__).resolve().parent
p=R/'private/sing-ops.html';h=p.read_text()
i0=h.index('/* ---- Invoices, emails from the office mailbox'); i1=h.index('\nconst VIEWS={',i0)
h=h[:i0]+'\n'.join((R/'src'/f).read_text().rstrip('\n') for f in ('billing.js','finance.js','board.js'))+'\n'+h[i1:]
p.write_text(h);print('inlined src/*.js into private/sing-ops.html')
