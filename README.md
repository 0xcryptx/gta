# GTA 6 Companion

An unofficial GTA VI (PS5) 100% completion guide and tracker. It's a static site (plain HTML, CSS and JS with no build step) that installs as a phone app (PWA) and works offline after the first visit.

## Deploy on GitHub Pages

1. Push this folder to a GitHub repo, for example `gta`.
2. Go to **Settings → Pages → Build and deployment**, choose **Deploy from a branch**, then pick `main` and `/ (root)`.
3. The site goes live at `https://<username>.github.io/gta/`. All links are relative, so the sub-path works as it is.
4. Set the real address for share previews, the canonical tags, the sitemap and robots.txt:
   ```
   python3 tools/set_base_url.py https://<username>.github.io/gta/
   ```
   This replaces the placeholder `https://YOUR-USERNAME.github.io/gta/` everywhere. If you add a custom domain (CNAME) later, run it again with the new URL.

To preview locally, run `python3 -m http.server` in this folder and open `http://localhost:8000/`.

## How the data works

The research data lives in `data/*.json`. The rules for it are in `data/SCHEMA.md`. Each page fetches its file when it loads:

| File | Used by |
|---|---|
| `meta.json` | Home (platform, last updated, notes) |
| `completion.json` | `completion/` (grouped checklist), home progress |
| `trophies.json` | `trophies/` (each trophy can carry `linkedCompletion`) |
| `watches.json`, `weapons.json`, `cards.json` | their tracker pages |
| `vehicles.json` | `vehicles/`: same layout as the game's Progress > Vehicles menu. `vehicles/?group=<id>` lists a group's classes (cars, service, standout), `vehicles/?set=<id>` lists one class |
| `waink.json` | `waink/`: WAiNK groups (landmarks, curiosities, …) as sets, like cards; `waink/?set=<id>` lists one group. `landmarks/` redirects to `waink/?set=landmarks` |
| `meditation.json` | `meditation/` (the page title follows `meta.json` `titles.meditation`, or the items' shared category) |
| `collectibles-other.json` | `other/`: one entry per other collectible type 100% needs, with `total` and `required` ("Need 100 of 125") |
| `tips.json` | `tips/` |

- If a file is missing or empty, its page shows "Data coming soon".
- Any entry opens at `item/?type=<file>&id=<id>`.
- Images are stored locally at `assets/img/<type>/<id>.webp`, with thumbnails in `assets/img/<type>/thumb/<id>.webp`. If an image is missing, the site falls back to `assets/img/placeholder.svg`. Trophies show the grade cups in `assets/img/trophy-grades/`.
- Ticks are stored in the visitor's browser (localStorage). Trophies and checklist items listed in `linkedCompletion` share their ticks.

**Testing with other data:** add `?data=some/folder/` to any URL. It loads JSON from that folder (relative to the site root) for the rest of the tab session. Add `?data=` with no value to switch back.

## Updating CSS or JS

When you change a file in `assets/css` or `assets/js`:

1. Bump `?v=N` on the `<link>` and `<script>` tags in every page.
2. In `sw.js`, set `ASSET_V` to the same number and bump `CACHE`, so phones that installed the app pick up the change.

## Structure

```
index.html                  home: overall meter, checklist entry, tracker tiles
completion/                 100% checklist (main section)
trophies/ watches/ weapons/ vehicles/ cards/ waink/ meditation/ other/ landmarks/ (redirect) tips/ collectibles/
item/                       one detail page for every entry
assets/css/style.css        light + dark themes (data-theme on <html>)
assets/js/core.js           data loading, progress store, links, theme, shared UI
assets/js/{home,completion,trophies,list,sets,collectibles,item,lightbox}.js   (sets.js = cards, WAiNK, vehicles)
assets/img/                 item images, placeholder, trophy grade cups
assets/logo/                logo, favicons, PWA icons, og-image
manifest.webmanifest, sw.js PWA + offline cache
tools/set_base_url.py       swaps the live URL everywhere
```

This is an unofficial fan project, not affiliated with Rockstar Games or Take-Two Interactive.
