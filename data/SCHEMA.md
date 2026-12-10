# Data contract (shared by the research agent and the build agent)

The site is static (GitHub Pages, served from a sub-path like `/gta/`, so ALL paths are relative).
Every section is rendered from JSON files in this `data/` folder. The research agent owns the
content of the JSON files; the build agent owns everything else and must render whatever is in them.

## Common item shape

Every list item in every file uses this shape (fields marked ? are optional, omit if unknown):

```json
{
  "id": "kebab-case-unique-within-file",
  "name": "Exact in-game name",
  "category": "group label used for filtering, e.g. 'Story', 'Pistols', 'Leonida Keys'",
  "summary": "One or two sentences shown on the card.",
  "location": "? Plain-text location (region / landmark / mission).",
  "how": ["? Step 1 to obtain/complete", "Step 2 ..."],
  "requirements": "? Unlocks needed, mission progress, cost, etc.",
  "missable": false,
  "details": "? Longer markdown-free paragraph(s) of extra info, separated by \\n\\n.",
  "tags": ["? free-form tags"],
  "images": [{ "url": "?", "caption": "?", "credit": "? source name" }],
  "videos": [{ "title": "Video title", "url": "https://www.youtube.com/watch?v=XXXX&t=123s", "timestamp": "2:03" }],
  "sources": [{ "title": "Page title", "url": "https://...", "site": "IGN / Reddit / Fandom / PowerPyx ..." }],
  "confidence": "confirmed | likely | unverified"
}
```

### Images (local only)

Every watch, trophy and card (and weapons where possible) gets an image of the actual thing,
DOWNLOADED INTO THE REPO. Never hotlink images on the site.

- Path: `assets/img/<type>/<id>.webp` (type = trophies | watches | weapons | cards), relative to the site root.
- `images[0]` is the main image: `{ "url": "assets/img/watches/<id>.webp", "caption": "...", "credit": "site name", "sourceUrl": "original page or image URL" }`.
- If no real image exists, omit `images` (or leave it empty). The site then shows the GTA-coloured
  "?" placeholder at `assets/img/placeholder.svg`. Never put the placeholder path in the data.
- EXCEPTION, trophies: no downloaded images. The site shows a trophy-cup icon for the trophy's
  `grade` (assets/img/trophy-grades/{platinum,gold,silver,bronze}.svg). Leave `images` empty on trophies.
- Images are resized to max 1200px on the long side, WebP quality ~80. A thumbnail for each one
  goes at `assets/img/<type>/thumb/<id>.webp` (max 320px). The site derives the thumbnail path from the main path.

`sources` must contain at least one entry. `confidence` = how well-sourced the entry is
(confirmed = 2+ independent sources agree).

## Files

- `meta.json`   - `{ "game": "...", "platform": "PS5", "lastUpdated": "YYYY-MM-DD", "notes": "...", "counts": { "trophies": n, "watches": n, "weapons": n, "cards": n, ... } }`
- `trophies.json` - `{ "items": [ ...common item + "grade": "Platinum|Gold|Silver|Bronze", "hidden": bool, "description": "official trophy description" ] }`
  Trophies also get `"linkedCompletion": ["<groupId>/<itemId>", ...]`: the completion.json items this
  trophy overlaps with (empty array if none). A trophy that needs several items done (e.g. "finish all
  story missions") lists all of them.
- `completion.json` - 100% checklist. `{ "groups": [ { "id", "name", "summary", "percentWeight"?, "items": [ ...common item ] } ] }`
  Groups may have "needed" (one-line 100% requirement shown under the heading) and "subgroupBy": "category" (items shown in collapsible sub-sections, e.g. Story chapters).
  Groups e.g. Story Missions, Side Missions/Strangers, Activities, Hobbies, Collectibles (link to watches/cards/weapons pages), Properties, etc.
- `watches.json` - `{ "items": [ ...common item ] }` - every luxury watch.
- `weapons.json` - `{ "items": [ ...common item + "baseWeapon": "...", "variantType": "e.g. unique/gold/collectible" ] }` - every weapon variant.
- `vehicles.json` - every vehicle, laid out like the game's Progress > Vehicles menu:
  `{ "total": 558, "baseTotal": 277, "baseRequired": 200, "groups": [ { "id", "name", "total", "summary", "optional"? } ], "sets": [ { "id", "name", "group": "<group id>", "total", "summary"? } ], "items": [ ...common item + "set": "<set id>", "number": n, "era"?, "style"?, "modShop"?, "vehicleClass"? (standouts), "stats"? ] }`.
  Groups: cars (9 classes), bikes, watercraft, aircraft, service (6 classes), standout (25 sets, `optional`: not needed for 100%).
  A group whose only set has the same id opens that list directly. `baseRequired` = how many items of the non-optional groups 100% needs.
  `stats` (GTABoss): speed/acceleration/handling out of 10, roadRating, offRoadRating, security, access, tracker, registerCost, sellValue.
  Images: `assets/img/vehicles/` (+ `thumb/`).
- `cards.json`   - `{ "items": [ ...common item + "set"?: "card set name", "number"?: n ] }` - every collectible card.
- `waink.json` - REPLACES landmarks.json. Same structure as cards.json:
  `{ "total": 108, "required": 100, "sets": [ { "id", "name", "total", "summary" } ], "items": [ ...common item + "set": "<set id>", "number"?: n ] }`.
  Sets: landmarks (31), curiosities (35), sculptures (23), peewees-billboards (4), no-flusher-tags (15).
  Images: `assets/img/waink/` (+ `thumb/`).
- `meditation.json` - `{ "items": [ ...common item ] }` - every meditation spot.
- Images for these two: `assets/img/landmarks/` and `assets/img/meditation/`, same rules as above.
- `collectibles-other.json` - `{ "items": [ ...common item + "total": n, "required": n ] }` - one entry per
  collectible TYPE that is needed for 100% and has no group of its own (i.e. not watches, weapons, cards,
  landmarks or meditation). E.g. Cocaine Flamingos total 125, required 100. Types not needed for 100% are left out.
- `tips.json`    - `{ "items": [ ...common item, category like 'Money', 'Combat', 'Hidden mechanics', 'Easter eggs' ] }`

If the game turns out not to have a given collectible type, still create the file with
`"items": []` and explain in `meta.json` notes.

## 100% accuracy fields (added)

completion.json groups may also carry:
- `"required": n` - only n of the group's items are needed for 100% (e.g. WAiNK 100, meditation 15).
  The group counts as complete at n ticks, and the % meter caps the group at n.
- `"optional": true` - the group is NOT needed for 100% (e.g. side quests). Shown, but left out of the % meter.
- `"needed"` - the one-line requirement shown under the group heading.

meta.json may carry `"neededFor100": { "<type>": "one line" }` for watches, weapons, cards, waink,
meditation and collectibles-other, e.g. "Not required for 100% (counts toward Discovered Styles 70/79)".
