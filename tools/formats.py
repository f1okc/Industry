#!/usr/bin/env python3
"""Pack index.html into other containers, in dist/.

    industry-compact.html   same browser, about a third of the size
    industry.svg            opens in a browser as an image document
    industry.xhtml          for hosts that only accept XML

Each one unpacks the exact index.html, using the browser's own gzip support.
"""
import base64, gzip
from pathlib import Path
ROOT = Path(__file__).resolve().parent.parent
DIST = ROOT / "dist"; DIST.mkdir(exist_ok=True)
html = (ROOT / "index.html").read_bytes()
version = (ROOT / "VERSION").read_text().strip()
b64 = base64.b64encode(gzip.compress(html, 9, mtime=0)).decode()
NOTE = f"Industry {version}, AGPL-3.0, based on GUST by Nautilus Labs. Source: https://github.com/f1okc/Industry"
UNPACK = (f'const b=atob("{b64}"),u=Uint8Array.from(b,c=>c.charCodeAt(0));'
          'const h=await new Response(new Blob([u]).stream().pipeThrough(new DecompressionStream("gzip"))).text();')

(DIST / "industry-compact.html").write_text(
    f'<!DOCTYPE html><!-- {NOTE} --><html lang="en"><head><meta charset="utf-8"><title>Industry</title>'
    '<style>body{margin:0;height:100vh;background:#000;color:#fc0;display:grid;place-items:center;font:600 16px system-ui,sans-serif}</style></head>'
    f'<body>Starting Industry<script>(async()=>{{try{{{UNPACK}document.open();document.write(h);document.close()}}'
    'catch(e){document.body.textContent="This browser is too old to unpack Industry. Use index.html instead."}})()</script></body></html>', "utf8")

BOOT = f'(async()=>{{{UNPACK}location.replace(URL.createObjectURL(new Blob([h],{{type:"text/html;charset=utf-8"}})))}})()'
(DIST / "industry.svg").write_text(
    f'<?xml version="1.0" encoding="UTF-8"?>\n<!-- {NOTE} -->\n<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 180" style="background:#000">'
    f'<path d="M140 60h40v14h-13v32h13v14h-40v-14h13V74h-13z" fill="#fc0"/><script><![CDATA[{BOOT}]]></script></svg>\n', "utf8")
(DIST / "industry.xhtml").write_text(
    f'<?xml version="1.0" encoding="UTF-8"?>\n<!-- {NOTE} -->\n<html xmlns="http://www.w3.org/1999/xhtml"><head><title>Industry</title></head>'
    f'<body style="background:#000"><script><![CDATA[{BOOT}]]></script></body></html>\n', "utf8")

print({f.name: f"{f.stat().st_size/1e6:.2f} MB" for f in sorted(DIST.iterdir())})
