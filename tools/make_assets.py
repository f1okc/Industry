#!/usr/bin/env python3
"""Regenerate src/assets/{icons,fonts}.css and iso639.js: the icon and type files
that get embedded in index.html so the interface never depends on a CDN.

Needs: npm i @fortawesome/fontawesome-free@7 @fontsource/big-shoulders-display \
       @fontsource/barlow @fontsource/ibm-plex-mono iso-639-1@3.1.7
       pip install fonttools brotli
Usage: python3 tools/make_assets.py path/to/node_modules
"""
import base64, re, subprocess, sys, tempfile
from pathlib import Path
ROOT = Path(__file__).resolve().parent.parent
NM = Path(sys.argv[1]); OUT = ROOT / "src/assets"; FA = NM / "@fortawesome/fontawesome-free"
b64 = lambda p: base64.b64encode(Path(p).read_bytes()).decode()

used = "\n".join((ROOT / p).read_text("utf8", "replace") for p in ("vendor/gust/index.html", "src/industry.js", "src/patches.py", "src/theme.css") if (ROOT / p).exists())
names = set(re.findall(r"\bfa-([a-z0-9]+(?:-[a-z0-9]+)*)", used))
css = (FA / "css/all.css").read_text("utf8")
# "--fa" declarations: .fa-foo, .fa-bar { --fa: "\f000"; }
glyph = {}
for sel, code in re.findall(r"((?:\.fa-[a-z0-9-]+\s*,?\s*)+)\{\s*--fa:\s*\"([^\"]+)\"", css):
    for n in re.findall(r"\.fa-([a-z0-9-]+)", sel): glyph[n] = code
def cp(code):
    code = code.replace("\\\\", "\\")
    m = re.match(r"\\([0-9a-f]+)", code, re.I)
    return int(m.group(1), 16) if m else ord(code[0])
want = {n: glyph[n] for n in sorted(names) if n in glyph}
uni = ",".join("U+%04X" % c for c in sorted({cp(c) for c in want.values()}))
rules = ['/*! Font Awesome Free 7 by @fontawesome - https://fontawesome.com License - https://fontawesome.com/license/free (Icons: CC BY 4.0, Fonts: SIL OFL 1.1, Code: MIT) Copyright 2025 Fonticons, Inc. Subset. */']
for fam, wt, f in (("Font Awesome 7 Free", 900, "fa-solid-900"), ("Font Awesome 7 Free", 400, "fa-regular-400"), ("Font Awesome 7 Brands", 400, "fa-brands-400")):
    with tempfile.NamedTemporaryFile(suffix=".woff2") as t:
        subprocess.run(["pyftsubset", str(FA / f"webfonts/{f}.woff2"), f"--unicodes={uni}", "--flavor=woff2", f"--output-file={t.name}", "--layout-features="], check=True)
        for alias in (fam, fam.replace("7", "6")):
            rules.append(f"@font-face{{font-family:'{alias}';font-style:normal;font-weight:{wt};font-display:block;src:url(data:font/woff2;base64,{b64(t.name)}) format('woff2')}}")
            break
rules.append(".fa,.fas,.far,.fab,.fa-solid,.fa-regular,.fa-brands{-moz-osx-font-smoothing:grayscale;-webkit-font-smoothing:antialiased;display:inline-block;font-style:normal;font-variant:normal;line-height:1;text-rendering:auto;text-align:center}"
 ".fa,.fas,.fa-solid{font-family:'Font Awesome 7 Free';font-weight:900}.far,.fa-regular{font-family:'Font Awesome 7 Free';font-weight:400}.fab,.fa-brands{font-family:'Font Awesome 7 Brands';font-weight:400}"
 ".fa::before,.fas::before,.far::before,.fab::before,.fa-solid::before,.fa-regular::before,.fa-brands::before{content:var(--fa)}"
 "@keyframes fa-spin{to{transform:rotate(360deg)}}.fa-spin{animation:fa-spin 1.2s linear infinite}")
rules += [f'.fa-{n}{{--fa:"{c}"}}' for n, c in want.items()]
(OUT / "icons.css").write_text("\n".join(rules))
print("icons:", len(want), "missing:", sorted(n for n in names if n not in glyph)[:40], (OUT / "icons.css").stat().st_size)

faces = ["/*! Big Shoulders Display (c) The Big Shoulders Project Authors, Barlow (c) The Barlow Project Authors, IBM Plex Mono (c) IBM Corp. All SIL OFL 1.1. */"]
for pkg, fam, wts in (("big-shoulders-display", "Big Shoulders Display", (700, 900)), ("barlow", "Barlow", (400, 500, 600)), ("ibm-plex-mono", "IBM Plex Mono", (400, 600))):
    for w in wts:
        faces.append(f"@font-face{{font-family:'{fam}';font-style:normal;font-weight:{w};font-display:swap;src:url(data:font/woff2;base64,{b64(NM / f'@fontsource/{pkg}/files/{pkg}-latin-{w}-normal.woff2')}) format('woff2')}}")
(OUT / "fonts.css").write_text("\n".join(faces)); print("fonts:", (OUT / "fonts.css").stat().st_size)
(OUT / "iso639.js").write_text((NM / "iso-639-1/build/index.js").read_text())
