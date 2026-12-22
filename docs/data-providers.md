# Data providers (0.04)

| Data | Provider | Licence / terms | Attribution shown | Commercial use | Caching / redistribution |
|---|---|---|---|---|---|
| Ski areas, lifts, runs | OpenSkiMap (from OpenStreetMap), via the openskistats `data` branch on GitHub | Open Database License 1.0 (stated in openskistats README; openskistats code is BSD-2-Clause Plus Patent) | "© OpenStreetMap contributors, OpenSkiMap" in Settings › About and in the comparison footnote | Allowed under ODbL | Allowed. A database built from it (our `resorts`, `lifts`, `runs` tables and `data/world`) must be offered under ODbL too. |
| Weather forecasts | Open-Meteo `/v1/forecast` | CC BY 4.0 data; free API is **non-commercial only** (open-meteo.com/en/pricing, checked 20–21 Dec 2026) | "Weather data by Open-Meteo.com (CC BY 4.0)" | Needs a paid plan (API Standard 1M calls/month, Professional 5M, Enterprise >50M; prices not published on the page) | Caching for your own app is fine; give attribution. |
| Weather alerts (US) | National Weather Service, api.weather.gov | US government work, public domain | Source link on each item | Yes | Yes. Send a User-Agent with contact details from the server. |
| Chain controls (California) | Caltrans CWWP2 | Public feed | Source link on each item | Yes | Yes |
| Avalanche danger (US) | Avalanche.org map layer | Terms not confirmed | Centre name and link on each item | **Ask first** | Unconfirmed; field names also unconfirmed against the live feed |
| Terrain tiles | AWS Terrain Tiles (Terrarium) | Mixed open sources; attribution required | "Terrain: Mapzen / AWS Open Data" | Yes with attribution | Tiles fetched per view; not stored |
| Borders, lakes, rivers | Natural Earth | Public domain | "Borders: Natural Earth" | Yes | Bundled |

## Evaluated, not used yet

| Option | Finding |
|---|---|
| tiles.openskimap.org GeoJSON (`ski_areas.geojson`, `runs`, `lifts`) | The official download. Not reachable from the build machine; the openskistats mirror on GitHub carries the same OpenSkiMap data (refreshed 19 Dec 2026). Allowing `tiles.openskimap.org` would let the importer also take the ~1,200 areas that have a point but no mapped runs. |
| openskistats.org | Statistics site built from the same data; used as the source. |
| Geofabrik OSM extracts | Full OSM data; far larger than needed for a ski directory. Not needed while OpenSkiMap is available. |
| Government directories, resort feeds | None connected. Lift and terrain status shows "Not connected". |
| MapLibre + PMTiles + Cloudflare R2 | A vector basemap would replace the terrain PNG tiles and Natural Earth layers. Not adopted in 0.04: the canvas map already matches the illustration style, has no recurring cost on GitHub Pages, and a switch would rebuild a working component. Worth revisiting if local-zoom detail (roads, towns) becomes a priority. |

## Fallback order

1. Valid cached copy (browser IndexedDB, then server cache)
2. Primary provider (Open-Meteo), one refresher per key
3. Secondary provider: none configured; the provider interface (`Providers.register`) is ready for one
4. Last-known copy, labelled with its age ("stale", "Outdated")
5. Unavailable state with the reason. Never a made-up forecast, lift status or road condition.

Safety information (advisories) keeps its own, shorter freshness rules and is never inferred from missing data.
