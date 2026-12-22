# Architecture audit (before 0.04)

Done on the 0.03 preview code (`waddle-next`, 21 Dec 2026) before any 0.04 change.

## What existed

| Area | 0.03 state |
|---|---|
| Frontend | One static page: vanilla JavaScript modules on a global `SA` namespace, d3 7.9 and topojson-client inlined by `build.mjs` into `dist/waddle.html` (2.2 MB). Canvas map, canvas snow scene, SVG chart. |
| Hosting | GitHub Pages (`deagany/deagany.github.io`), `/waddle` (0.02) and `/waddle-next` (0.03 preview). No server, no build service. |
| Backend / database | None. No PostgreSQL, PostGIS, Redis or Supabase in use, despite the 0.01 spec naming them. |
| Accounts | None. Favorites, alerts and settings live in the browser's `localStorage`. |
| Weather provider | Open-Meteo `/v1/forecast`, called directly from each user's browser (14 hourly variables, 3 past + 8 forecast days for the overview; 3 levels × 16 days for an opened resort; 31 days of daily snowfall). |
| Advisory providers | NWS alerts, Caltrans chain controls (12 hand-mapped California resorts), Avalanche.org map layer, all called from the browser. |
| Map data | Natural Earth 110m/50m bundled; AWS Terrarium elevation tiles fetched per view. |
| Resort data | 144 hand-entered resorts in `js/resorts.js`. |
| Caching | IndexedDB in each browser: forecasts 1 h, advisories by feed TTL with a 24 h stale fallback. Nothing shared between users. |
| Tests | Node unit tests (snow model, scene geometry, advisories) and a Playwright run against stand-in responses. |

## Redundant requests and traffic found

1. **Start-up loads every resort.** `App.load()` asked for all 144 resorts (5 requests of 35 locations) on every open and every hour. Fine at 144; with a 4,800-resort directory the same code would request ~4,800 locations per user per hour.
2. **Overview cache key was the chunk, not the resort.** A different grouping (for example favorites sorted first) produced different keys, so a cached resort could be fetched again.
3. **No request merging.** Two parts of the app asking for the same resort at the same moment (preview card and forecast screen) made two requests.
4. **Detail loads were not deduplicated** and were repeated from IndexedDB even when already in memory.
5. **Each browser fetches independently.** 1,000 users looking at Tahoe make 1,000 identical provider calls. Unavoidable without a shared server; the cost lands on each user's own free quota rather than the operator's, but the free Open-Meteo tier is for non-commercial use only.
6. Timeline scrubbing and playback were already local (no requests) — kept and now tested.

## Map rendering

Canvas redraw per animation frame over every resort marker. With 144 resorts this was cheap; with 4,800 the per-frame loop is still cheap (no allocation for resorts without data) but labels and clustering needed new rules. Terrain tiles are the heaviest network item on the map (one 256 px PNG per tile, zoom ≤ 11).

## Reusable pieces

Snow model (`Snow.derive`, ride scores, confidence), scene renderer (now instantiable per canvas), timeline window logic, advisory providers and severity model, IndexedDB cache, Playwright harness.

## Cost exposure before 0.04

Operator cost: $0 (static hosting, users call providers directly). Risk: Open-Meteo's free tier is non-commercial; any commercial launch needs a paid plan regardless of architecture.

## What 0.04 changes

See `data-optimization.md` (request tiers, caching, dedupe), `data-providers.md` (sources and licences), `cost-projections.md` (scenarios and per-user costs) and `coverage-report.md` (world import).
