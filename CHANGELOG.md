# Changelog

## 0.05 — 2026-12-22 (not deployed)

UI/UX overhaul. Details and test results: `docs/v0.05-report.md`.

- **Design system:** one set of tokens for light and dark, one icon style, one mountain icon used in navigation, lists and on the map.
- **Map:** simplified terrain with contour lines; count circles, mountain icons and value pills by zoom, never overlapping; six layers; opens on your favorites, home or nearest ski region; region switcher; resort list as an alternative to the map.
- **Discover:** new tab replacing the Where to ride button. World, Near me or Favorites, by continent, country, state or ski region, with six rankings and a plain statement of how many resorts were ranked.
- **Forecast:** new order, scene redrawn with the Alpine Asset Pack, condition cards with sources, ride score broken into parts. Tap the scene for the backflip.
- **Tree:** rebuilt to the concept sheets: about three riders tall, narrower tiers, visible trunk, snow bands with a green fringe, tip in view in deep snow.
- **Compare:** sticky names, best value marked, differences only, suggested and nearby resorts.
- **Favorites:** cards, sorting, overview map, and only the sections that have something in them.
- **Speed and data:** the page is a third of its former size; start-up asks for your own resorts instead of 144; older forecasts show while new ones load and when offline.
- **Fixed:** links straight to another tab, Forecast screen wider than the phone, repeated layout of off-screen scenes.
- **Source:** the app is now built from `src/` with `node build.mjs`.


## 0.04.1 — 2026-12-21 (preview)

Resort comparison, worldwide coverage and data optimization. Published at /waddle-next; /waddle stays on 0.02.

### Added
- **World directory:** 4,813 named, located ski areas in the app (6,870 records imported) from OpenSkiMap /
  OpenStreetMap via openskistats (ODbL). Types (alpine, local hill, Nordic, indoor), permanent status
  (operating / closed / unknown), alternate names in original scripts, transliterations, region, lifts and runs mapped.
  Waddle's 144 original resorts keep their ids, favorites and links (131 matched automatically, 11 by hand-checked
  pairs, 2 kept as Waddle-only records).
- **Import pipeline** (`tools/import_world.py`): schema validation, name splitting by script, permanent ids in
  `import/registry.json`, idempotent re-runs (same ids on re-import, tested), duplicate flags (44 pairs, never merged),
  interconnected areas (245), missing-upstream flags (records kept), manual corrections (`import/overrides.json`),
  run history, coverage report (`docs/coverage-report.md`).
- **Database** (`server/db/migrations/0001–0003`, `tools/load_db.py`): PostgreSQL + PostGIS schema for resorts, lifts,
  runs, imports, corrections, weather cache, refresh locks, circuit breakers, usage, pricing, budgets, demand tiers,
  regional summaries and per-user comparisons/favorites with row-level security. Typo-tolerant multilingual search
  (`search_resorts`) and `nearby_resorts`. Loaded and queried on a local PostGIS 3.4 / PostgreSQL 16.
- **Comparison** (new Compare tab): up to four resorts; add from the map card, forecast screen, search, rankings,
  favorites or recently viewed; remove, replace, reorder; save on the device; share by link. Miniature snow scenes on
  one shared scale; shared timeline (Now, 24H, 3D, 7D, 14D) with play and scrub; "Same moment" and
  "Same local time" modes; unit switch; metrics in four expandable groups (snow, weather, operations, travel)
  with "Not connected" / "Not available" instead of guesses.
- **Recommendations:** deterministic scores for best powder, carving, visibility, lowest wind, most expected snowfall,
  shortest commute (straight line) and best overall match. Riding-style choices and adjustable weights that always
  total 100%. Missing categories are dropped and explained; closed areas are excluded; advisories are shown apart
  from scores; scores are labelled as not safety ratings.
- **Demand-based weather:** start-up loads only popular, favorite, compared and recently viewed resorts; zooming into a
  region loads at most 40 more after the map stops; per-resort cache keys; concurrent requests merged.
- **Map:** world-scale clustering for 4,800 areas, type and closed-area filters, mapped runs (by difficulty) and lifts at
  local zoom, fetched per resort only at that zoom.
- **Search:** typos, other scripts (ニセコ, 용평), transliterations, region and country.
- **Forecast screen:** "About this ski area" with mapped facts, website and source; compare button.
- **Server (not deployed):** Supabase Edge Functions `forecast` (shared cache, provider-cell keys, request merging across
  instances, stale-while-revalidate, retries with back-off, circuit breaker, budget guard, ETags, CORS), `/summary`
  (regional summaries from cache only), `/watch` (compact summaries using the same snow model), and `admin`
  (protected usage data). Admin dashboard page and cost simulator. `.env.example`.
- **Apple Watch:** SwiftUI source for favorites, detail and two-resort comparison (Digital Crown or swipe), offline cache,
  hourly background refresh. Not built.
- **Docs:** `docs/architecture-audit.md`, `data-optimization.md`, `cost-projections.md`, `data-providers.md`,
  `coverage-report.md`.

### Changed
- US advisories now recognise resorts by country code (the directory says "United States").
- Original resorts take elevations from mapped runs unless the mapped range is far smaller than the hand-checked one.

### Server (22 Dec 2026)
- Live on Supabase project `waddle` (free plan, us-west-1): migrations 0001, 0002+0003 (combined), 0004 applied; 6,870 ski areas, 33,479 lifts and 98,736 runs loaded in the database (96 MB) with `waddle_import_url()` from the `waddle-db-load` branch; Edge Functions `forecast` (with `/watch`, `/summary`, `/health`) and `admin` deployed. The /waddle-next preview now gets forecasts through the server.
- Checked against the real Open-Meteo: first request a miss, repeat a cache hit in 289 ms round trip from the database; provider cell recorded per resort; admin answers 403 without a token; no Supabase security warnings.

### Not done
- Admin dashboard password (ADMIN_TOKEN secret) not set yet.
- No accounts yet, so comparisons are saved on the device only.
- No live lift, terrain, trail, parking, snow-report or webcam feeds; no driving distance or time (no routing service).
- Precipitation probability is not requested from the provider, so it shows "Not in forecast".
- ~1,200 upstream ski areas without coordinates are not shown.
- MapLibre/PMTiles map not adopted (see docs/data-providers.md).
- Real-traffic cache hit rate, device frame rate and real provider behaviour not measured.

## 0.03 — 2026-12-21 (preview)

Resort warnings, closures and travel advisories. Published first at /waddle-next; /waddle stays on 0.02 until approved.

### Added
- Advisory system (`js/advisories.js`) with one shape for every item: category, severity, title, description,
  affected area, effective / expiry / last-updated times, official source link, predicted or official, stale flag.
- Four severity levels plus gray: Normal (green), Advisory (yellow), Warning (orange), Critical (red),
  Unavailable / outdated (gray). Highest first; an outdated copy never leads.
- Sources:
  - US National Weather Service active alerts for the resort's point (api.weather.gov). Original wording kept.
  - Caltrans chain-control status (cwwp2.dot.ca.gov) for hand-mapped routes to 12 California resorts,
    control points within 80 km. Status codes mapped from the Caltrans chart; "Not Reported" is gray.
  - Avalanche.org forecast zones (US). Shown as regional backcountry danger, never as in-resort conditions.
  - Forecast-based notices from Open-Meteo data: heavy snowfall, strong wind, extreme cold, freezing rain,
    rain on snow, whiteout, rapid temperature change. Always labelled "Predicted, not official".
- Resort operations are listed as gray "not connected": no feed, so nothing is implied about lifts or closures.
- Forecast screen: advisory pill on the scene that follows the timeline; tap for the full list
  (Now / Coming up / Sources), with original wording, times in resort time, and source links.
- Timeline chart: thin severity-coloured bars along the top where advisories apply.
- Map: small warning flag on markers; filter "Has advisories / None found".
- Favorites: Advisories section with "New since your last visit", "No longer listed (this does not mean
  conditions are safe)" and a next-two-days summary. The Favorites badge counts new official advisories and
  predicted warnings. In-app only: no push notifications.
- Settings: minimum severity and categories for advisory news.
- Official feeds cached in the browser (IndexedDB); if a feed fails, a copy up to 24 h old is shown as Outdated.

### Not in 0.03
- Apple Watch, push notifications, resort-operations feeds, route planning, highway segment highlighting,
  official alerts outside the US, Caltrans closures beyond chain-control codes.
- The real NWS, Caltrans and Avalanche.org services were not reachable from the build machine; all advisory
  tests ran on stand-in responses built from their documentation. Avalanche.org field names are unconfirmed.

## 0.02 — 2026-12-20

A redesign around one idea: show snow conditions within seconds. Built as a fork; 0.01 is untouched.

### Added
- Signature snow scene (`js/scene.js`): an oversized conifer fixed to the ground, a 180 cm snowboarder holding
  a board, and a penguin, all standing on the snow surface. Drawn as vector shapes in world centimetres.
- 2D camera: pans up as snow deepens, zooms out only when needed, and can reveal the tree top or a buried tree.
- Depth ruler on the scene in cm/m or in/ft, with a label on the snow surface and a dashed "now" marker.
  The ruler, snow and characters share one transform, so camera moves cannot change a measurement.
- Snow layers: fixed earth, current snowpack (dashed reference), snowpack at the selected time, and new snow
  drawn brighter on top. Depth comes from the weather model; new snowfall is reported separately, with any
  difference labelled as settling or melt.
- Weather-reactive rider: storm, cold, warm and wet outfits, raised or lowered goggles, face covering,
  braced posture in strong gusts, celebration in exceptional powder.
- Penguin behaviour: walks around and usually settles to the right of the rider; blinks, glances, hops,
  sits at night, looks up in snowfall, wears a scarf below -10 °C.
- Weather background: sun, moon and stars, clouds, snowfall and rain particles, wind, fog.
- Snow look by estimated quality: powder, heavy or wet, ice with highlights, slush with puddles.
- Forecast chart: model snow depth as a line with hourly snow and rain bars, scrubbable, with NOW, 24H, 3D,
  7D and 14D ranges, playback, and a dotted line beyond five days.
- Light and dark appearance (auto, light, dark) and a Settings sheet.
- Light haptic ticks where the browser supports vibration.
- Discovery lists: best powder today, biggest upcoming storms, most snow this week, best nearby,
  best upcoming riding conditions.
- Tests for camera and ruler geometry (`test/scene.test.js`).

- Nine more California and Nevada resorts, including Sierra-at-Tahoe, Mt. Rose, Boreal, Homewood and June Mountain (144 in total).
- The scene is framed tightly, with the rider about two thirds of the frame, after the hand sketch.
- On phones the scene fills about half the screen. The resort name, new-snow number and estimated quality sit in a compact header above it; the timeline, depth line and details sit below.

- Explore map: shaded terrain drawn from elevation tiles in the app's colours, state and province lines (US, Canada, Australia, Brazil, China, India, Indonesia, Russia, South Africa), major lakes and rivers, and country and state names. The map now uses the standard web-map projection so terrain lines up.

- Explore map restyled to match the scene artwork: flat colour bands for elevation with soft contour edges and two-tone shading, seasonal snow on the terrain (an illustration by latitude, elevation and date, not snow data), small decorative conifers on mountain slopes, and the scene's sky blue, snow lavender, pine teal and navy.
- Resort markers are rounded cream badges with a navy outline; snow piles on top of each badge with new snow or, in the new Depth view, model snow depth.

- Forecast screen: Snow report and Webcams buttons under the timeline. Nine resorts link straight to the resort's own page; the rest open a web search.

### Changed
- The app is now called Waddle (it was Driftline). Saved favorites, alerts and settings carry over.
- Navigation is three sections: Explore, Forecast, Favorites. Settings moved behind the menu button.
- The resort page is now the Forecast screen: a large new-snow number, estimated quality, the scene, the
  chart, and everything else in expandable sections.
- Explore: tapping a marker opens a preview card; search and filters open as sheets. Markers show
  conditions now and new snow over a chosen window (24 hours, 3 days, 7 days).
- Compare now lives in Favorites and compares your saved resorts.
- Larger type and touch targets throughout.

### Removed
- The mountain cross-section view, replaced by the snow scene.
- Map time-scrubbing, the terrain overlay and the separate Compare list. The map now always shows the present.
- The "clear and calm" and "light wind" map filters and the summit-elevation filter.

### Not in this version
- The Apple Watch app, iPhone app, widgets and complications. They need a Mac with Xcode.
- Resort feeds (lifts, terrain, official reports, webcams), push notifications, accounts and sync.
