# Data optimization (0.04)

## Four layers, cached separately

| Layer | Contents | Where it comes from | Refresh | Cache |
|---|---|---|---|---|
| 1 Directory | 4,813 ski areas: id, name, point, elevations, type, status, alternate names | `data/world/directory.json` (712 KB, 238 KB gzipped), built monthly by `tools/import_world.py` | Monthly import | Browser HTTP cache / CDN; PostgreSQL `resorts` on the server |
| 2 Detail and geometry | Names, websites, terrain stats per country; lifts and runs per resort | `data/world/details/<CC>.json` (e.g. US: 325 KB, 41 KB gzipped); `data/world/geo/<id>.json` | Monthly | Fetched only when a resort is opened (details) or the map is at local zoom (geometry) |
| 3 Weather | Open-Meteo hourly forecasts | Provider, via browser or the shared server | 60 min fresh, 6 h stale | IndexedDB per resort; server `weather_cache` keyed by provider cell |
| 4 Operations and advisories | NWS, Caltrans, Avalanche.org | Providers | 5–30 min by feed; 24 h stale fallback shown as Outdated | IndexedDB; server `advisories_cache` (schema ready) |

Refreshing one layer never invalidates another: each has its own key prefix and TTL.

## Request tiers in the app

| Tier | When | What is requested |
|---|---|---|
| 1 World view | Map zoomed out | Nothing new. Shows resorts already loaded (popular + personal); status says "zoom in for more". |
| 2 Region | Map zoom ≥ 12 (about a 3,000 km wide view) | After the map stops for 600 ms, the 40 largest visible resorts without a forecast. A newer view drops the queued part of an older one. |
| 3 Resort | Forecast opened or added to a comparison | Three elevation levels × 16 days + 31 days of daily snowfall, once per hour per resort. |
| 4 Personal | Favorites, comparison, last 8 viewed, the 144 original resorts | Loaded at start and refreshed hourly while the app is open. |

Adding resorts to the directory adds no background requests: forecasts are only fetched when a resort is looked at.

## Request merging

- **Browser:** each resort is claimed synchronously before any network wait, so a second caller waits for the first (`Data.inflight`). Detail loads are merged the same way and served from memory while fresh.
- **Server:** an in-memory map merges identical requests inside one edge instance; a lease row in `weather_locks` makes one instance refresh a key while the others poll the cache for up to 6 s. If the refresher dies, the lease expires after 20 s.
- **Stale-while-revalidate:** between 60 min and 6 h the server answers with the cached copy (`X-Waddle-Cache: stale`) and refreshes it once in the background.

## Shared weather grid

Open-Meteo reports the model cell it used (`latitude`/`longitude` in the response). The server stores forecasts under `weather:open-meteo:best_match:{cell}:{elevation}:{days}:{hour}` and records each resort's cell. Two resorts share a forecast only when the provider put both in the same cell **and** the elevation (rounded to 25 m, the value actually sent) is the same. Resorts are never merged because they are close. Official snow depth, lift operations, closures and announcements stay per resort.

Before a resort's cell is known, forecasts are cached by request parameters (`weather_request_map`), as the spec allows.

## Measured results (stand-in providers, 21 Dec 2026)

All measurements below are from automated tests in this repository against stand-in responses; none came from real users.

| Check | Result |
|---|---|
| Start-up, fresh browser | 13 requests, 165 locations (popular + favorites + last viewed). Loading the whole directory the 0.03 way would be about 4,813 locations: **96.6% fewer**. |
| Zoom into the Alps | +40 locations (cap), one debounced batch |
| Two concurrent loads of the same resort | 1 location requested, 1 merged |
| Comparison timeline: 40 scrub steps | 0 requests (20 before, 20 after) |
| Server: 200 identical concurrent requests across two simulated instances | **1 provider call**, 198 merged, 1 waited via the lease |
| Server: second user opening the app | 144 of 144 forecast lookups from cache, 0 provider calls |
| Server: cached response time | p50 2.2 ms, p95 3.5 ms (local database, no network; real latency adds the network round trip) |
| Provider down | stale copy served and labelled; uncached points get 503 with a reason |
| Circuit breaker | opens after 5 failed refreshes, no calls while open (1 → 30 min back-off) |
| Budget at 100% of plan allowance | no refreshes; cached copies served; uncached forecasts return "monthly provider budget reached" |

Not measured: hit rate under real traffic, real provider latency, 60 FPS on devices (the comparison screen redraws four canvases per frame; tested only in headless Chromium).

## Budget protection

`budgetGuard()` reads month-to-date billing units from `provider_usage`, the plan allowance and price from `provider_pricing`, and the budget from `budgets`.

| Share used | Action |
|---|---|
| 50% | Alert row in `budget_events` |
| 75% | Fresh period doubled (fewer refreshes) |
| 90% | Only high-priority requests refresh; everyone else gets cached copies |
| 100% | No forecast refreshes; cached copies only |

Advisories are not throttled: they come from government feeds with no fee. Nothing is ever purchased or upgraded automatically.

## Refresh targets in use

| Data | Target in spec | 0.04 |
|---|---|---|
| Resort coordinates, elevation, trails | 30–90 days | Monthly import (configurable) |
| Hourly forecasts | 1–3 h | 60 min fresh, 6 h stale (`FORECAST_FRESH_MIN`, `FORECAST_STALE_MIN`) |
| Highway closures | 2–5 min | Caltrans 5 min |
| Severe weather alerts | event-driven | NWS polled every 10 min (no push feed connected) |
| Lift operations, snow reports | 5–15 / 30–60 min | No feed connected; shown as "Not connected" |
| Webcams | on demand | Links only |
