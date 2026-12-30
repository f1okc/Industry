#!/usr/bin/env python3
"""Build index.html from the pinned GUST source plus Industry's patches and layer.

    python3 tools/build.py            build index.html
    python3 tools/build.py --list     list every engine patch

No dependencies beyond Python 3.9+. Edit src/, never index.html.
"""
import colorsys, datetime, re, sys
from pathlib import Path
ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "src"))
import patches  # noqa: E402

REPO = "f1okc/Industry"
VERSION = (ROOT / "VERSION").read_text().strip()
read = lambda p: (ROOT / p).read_text("utf8")


def recolor(line):
    """Pull GUST's leftover blues, greens and purples onto black, gray and yellow."""
    def pick(r, g, b):
        h, l, sat = colorsys.rgb_to_hls(r / 255, g / 255, b / 255)
        if not (75 < h * 360 < 330 and sat > .06): return None
        if sat > .45 and l > .35: return (217, 217, 217) if h * 360 > 245 else (255, 204, 0)
        v = round((.3 * r + .59 * g + .11 * b) * (.72 if l < .4 else 1))
        return v, v, v
    def hexed(m):
        c = pick(*(int(m[1][k:k + 2], 16) for k in (0, 2, 4)))
        return "#%02x%02x%02x" % c if c else m[0]
    def rgbed(m):
        c = pick(*map(int, m.group(2, 3, 4)))
        return f"{m[1]}{c[0]}, {c[1]}, {c[2]}" if c else m[0]
    line = re.sub(r"#([0-9a-fA-F]{6})\b", hexed, line)
    return re.sub(r"(rgba?\()(\d+), ?(\d+), ?(\d+)", rgbed, line)


# Where recolor() applies: base styles, shell markup, error page, file viewers.
# Browser skins, the holiday theme and the Discord client keep their own colors.
ZONES = [("<style>", '<style id="skinStyles">'), ("(Co-Browse + Drop)", "</style>"), ("</head>", 'id="discordTemplate"'), ('id="logs"', 'id="gust-libcurl-src"'),
         ("function renderErrorPage(", "const SEARCH_ENGINES"), ("function makePdfViewer", "function loadViewerPage")]


def main():
    if "--list" in sys.argv:
        for i, (name, *_ ) in enumerate(patches.P, 1): print(f"{i:3}. {name}")
        return
    s = read("vendor/gust/index.html")
    bad = []
    for name, old, new, n in patches.P:
        if s.count(old) != n: bad.append(f"  {name}: expected {n}, found {s.count(old)}")
        s = s.replace(old, new)
    if bad: sys.exit("Patches that no longer match GUST:\n" + "\n".join(bad))

    # Goes into the engine's page runtime, which is itself a template literal.
    s = s.replace("@@FRAME@@", read("src/frame.js").replace("\\", "\\\\").replace("`", "\\`").replace("${", "\\${"))

    s = re.sub(r"(\.cntp-logo \{[^}]*?)background: url\(\"data:image/svg\+xml,.*?\"\)", r"\1background: none", s, count=1)
    # Fragments replaced whole: head assets, new tab page, About credits.
    def between(s, a, b, new, inclusive=True):
        i = s.index(a); j = s.index(b, i) + (len(b) if inclusive else 0)
        return s[:i] + new + s[j:]
    s = between(s, "    <!-- Shell UI icons, fonts, and helper assets", "onerror=\"window._gustDirectIsoFail=true\"></script>", "@@ASSETS@@")
    s = between(s, '    <meta name="description"', "<title>GUST Browser</title>", "@@META@@")
    s = re.sub(r'<link rel="icon" type="image/svg\+xml" href="[^"]*" ?/?>', "@@ICON@@", s, count=1)
    s = between(s, '                    <button class="nt-wallpaper-btn" id="ntGithubBtn"', '<div class="nt-favorites" id="ntFavorites"></div>\n                    </div>', "@@NEWTAB@@")
    a = s.index("The team behind GUST"); a = s.rindex('<div style="display:flex;flex-direction:column;gap:6px;', 0, a)
    b = s.index("Proxy cache, storage, sessions</span>", a); b = s.index("</div>\n", s.index("</div>\n", b) + 1) + 7
    s = s[:a] + "@@CREDITS@@\n" + s[b:]

    # Rename what people see and what is stored. Internal __gust* identifiers stay,
    # which keeps upstream diffs readable. Very long lines are minified libraries.
    out = []
    holiday, zone, z = False, None, 0
    for line in s.split("\n"):
        if '<style id="holidayStyles">' in line: holiday = True
        elif holiday and ("</style>" in line or "(Co-Browse + Drop)" in line): holiday = False
        if len(line) < 3000:
            line = re.sub(r"\bGUST\b(?! Link)|\bGust\b", "Industry", line).replace("GUST Link", "Industry Link")
            line = re.sub(r"\bgust:(?=[^:])", "industry:", line)
            line = re.sub(r"\bgust(?=_(default|p_|ai_|updater_handles))", "industry", line)
            line = line.replace("gust-link-local", "industry-link-local").replace("'gust-preferences'", "'industry-preferences'")
            line = line.replace("ERR_INVALID_GUST_", "ERR_INVALID_INDUSTRY_").replace("'gust_' + peerId", "'ind_' + peerId")
            line = re.sub(r"\bdata-gust-industry:", "data-gust-gust:", line)
            if not holiday:  # GUST's blues become Industry's yellow
                line = re.sub(r"(?i)(#|%23)9de5ff", r"\1ffcc00", line)
                line = re.sub(r"(?i)#70d4ff", "#ffdd4d", line)
                line = re.sub(r"\b(157, ?229, ?255|141, ?217, ?255|100, ?210, ?255)\b", "255, 204, 0", line)
                line = re.sub(r"(?i)#(38bdf8|22d3ee|c084fc|c9a2ff)\b", "#d9d9d9", line)
                line = re.sub(r"\b56, ?189, ?248\b", "217, 217, 217", line)
            line = line.replace("fa-wind\"", "fa-industry\"").replace("Space Grotesk", "Barlow").replace("JetBrains Mono", "IBM Plex Mono")
        if zone is None and z < len(ZONES) and ZONES[z][0] in line: zone = ZONES[z][1]
        elif zone and zone in line: zone, z = None, z + 1
        if zone and len(line) < 3000 and "skin-tile-name" not in line and ".sk-" not in line: line = recolor(line)
        out.append(line)
    assert z == len(ZONES) and zone is None, f"recolor zones moved: stopped at {z}"
    s = "\n".join(out)

    esc = lambda css: css.replace("</style", "<\\/style")
    s = s.replace("@@ASSETS@@", f'<style id="industryFonts">\n{esc(read("src/assets/fonts.css"))}\n</style>\n<style id="industryIcons">\n{esc(read("src/assets/icons.css"))}\n</style>\n<script>\n{read("src/assets/iso639.js")}\nwindow._iso639Ready=true;\n</script>')
    now = datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    s = s.replace("@@META@@", f'''    <meta name="description" content="Industry: a whole browser in one HTML file." />
    <meta name="theme-color" content="#000000" />
    <meta name="industry-build" content="{VERSION} {now}" />
    <title>Industry</title>''')
    s = s.replace("@@ICON@@", """<link rel="icon" type="image/svg+xml" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Cpath fill='%23ffcc00' d='M0 0h32v32H0z'/%3E%3Cpath d='M6 5h20v6h-7v10h7v6H6v-6h7V11H6z'/%3E%3C/svg%3E" />""")
    s = s.replace("@@NEWTAB@@", read("src/newtab.html").rstrip())
    s = s.replace("@@CREDITS@@", read("src/credits.html").rstrip())
    # The Industry theme and layer go last so they win over, and can see, everything.
    s = s.replace("</head>\n\n<body>", f'<style id="industryTheme">\n{esc(read("src/theme.css"))}\n</style>\n</head>\n\n<body>', 1)
    anchor = "            init();\n        })();\n"
    assert s.count(anchor) == 1, "init anchor moved"
    s = s.replace(anchor, read("src/industry.js").replace("</script", "<\\/script") + "\n" + anchor)
    s = s.replace("@@REPO@@", REPO).replace("@@BUILD_DATE@@", now).replace("@@VERSION@@", VERSION)
    notice = f"""<!--
  Industry {VERSION} - https://github.com/{REPO}
  A modified version of GUST by Nautilus Labs (https://github.com/nautilus-os/GUST),
  modified {now[:10]}. Copyright of the original remains with its authors.
  Licensed under the GNU AGPL v3.0; complete source and license at the address above.
  Generated by tools/build.py: edit src/, not this file.
-->"""
    s = re.sub(r"(?i)<!doctype html>", lambda m: "<!DOCTYPE html>\n" + notice, s, count=1)
    left = re.findall(r"@@[A-Z_]+@@", s)
    assert not left, left
    (ROOT / "index.html").write_text(s, "utf8")
    print(f"index.html  {len(s.encode())/1e6:.2f} MB  {len(patches.P)} patches  {now}")


main()
