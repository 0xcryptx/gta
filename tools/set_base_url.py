#!/usr/bin/env python3
"""Swap the site's base URL everywhere (canonical, og/twitter tags, JSON-LD, sitemap, robots, core.js).

usage: python3 tools/set_base_url.py https://your-name.github.io/gta/

Run from anywhere. It replaces whatever base URL is currently set (the placeholder
https://YOUR-USERNAME.github.io/gta/ by default) with the new one.
"""
import os, re, sys

if len(sys.argv) != 2 or not re.match(r"^https?://", sys.argv[1]):
    sys.exit(__doc__)
new = sys.argv[1].rstrip("/") + "/"
root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
core = os.path.join(root, "assets", "js", "core.js")
old = re.search(r'baseUrl:\s*"([^"]+)"', open(core).read()).group(1)
if old == new:
    sys.exit("Base URL is already " + new)

changed = 0
for d, dirs, files in os.walk(root):
    dirs[:] = [x for x in dirs if x not in (".git", ".claude", "data", "node_modules")]
    for f in files:
        if f.endswith((".html", ".xml", ".txt", ".js")):
            p = os.path.join(d, f)
            s = open(p, encoding="utf-8").read()
            if old in s:
                open(p, "w", encoding="utf-8").write(s.replace(old, new))
                changed += 1
print(f"{old} -> {new} in {changed} files")
