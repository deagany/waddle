# Waddle documentation

Version 0.02 · 20 December 2026

## Overview

Waddle is a browser-only snow forecast app for 144 ski resorts worldwide, live at [deagany.github.io/waddle](https://deagany.github.io/waddle/). It fetches forecasts from Open-Meteo in the visitor's browser, estimates snow quality from them, and shows the result as an illustrated snow scene, a scrubbable chart and a terrain map. It was called Driftline until 0.02.

The site is one HTML file with no server, accounts or database. Favorites, alerts and settings stay in the visitor's browser.

| Tab | What it is for |
| --- | --- |
| Explore | A terrain map of every resort, with new snow, depth, temperature or wind on each marker |
| Forecast | One resort: the new-snow number, the snow scene, the timeline and expandable details |
| Favorites | Saved resorts, powder days ahead, a side-by-side comparison and snowfall alerts |

Settings (units, light or dark appearance, ride style, wind sensitivity, home location) open from the menu button.

## Explore map

The map draws real terrain in the same illustrated style as the snow scene. Drag to pan, pinch or scroll to zoom, and tap a marker for a preview card with an Open forecast button.

- **Terrain.** Elevation is drawn as flat colour bands with soft contour edges and one step each of shadow and highlight.
- **Lines and water.** Coastlines, country borders, lakes and major rivers. State and province lines cover the US, Canada, Australia, Brazil, China, India, Indonesia, Russia and South Africa.
- **Names.** Country names at wide zoom, state and province names closer in, resort names closer still.
- **Night.** The darker half of the map is where it is night now.

Two things on the terrain are illustration, not data:

- **White terrain** follows a seasonal snow line computed from latitude, elevation and the date. It makes the map wintry in December and greener in July, reversed in the southern hemisphere. The resort markers carry the forecast.
- **Small conifers** are placed by a fixed pattern on slopes between 600 and 2,500 m. There is no land-cover data behind them.

### Markers

Each resort is a cream badge with a navy outline. An orange outline marks a favorite or the selected resort. Falling flakes mean it is snowing there now. At wide zoom nearby resorts merge into a navy badge with a count; tap it to zoom in.

| Filters > Show | Badge centre | Snow piled on the badge |
| --- | --- | --- |
| New snow | Estimated surface now | New snow over the chosen window |
| Depth | Lavender with snow, brown with none | Model snow depth now |
| Temp | Mid-mountain temperature now | None |
| Wind | An arrow pointing where the wind blows, coloured by gusts | None |

### Search and filters

- **Search resorts** finds a resort by name or country and opens its forecast.
- **Filters** sets what the markers show, the forecast window (24 hours, 3 days or 7 days), a minimum amount of new snow in that window, and which estimated snow qualities to keep.
- **Where to ride** opens five ranked lists, described under Favorites and rankings.

## Forecast screen

The Forecast tab shows one resort. On a phone the header sits on top, the snow scene fills about half the screen, and the timeline and details sit below.

### Header

| Element | Meaning |
| --- | --- |
| Resort name | Tap to pick another resort |
| Star, bell, menu | Save as favorite, set a snowfall alert, open Settings |
| Large number | Estimated new snow. With the timeline at now, it is the total over the selected range. After scrubbing, it is the total from now to the selected time. |
| Quality line | Estimated surface and temperature at the selected time |

### Timeline

The chart line is the weather model's snow depth at the chosen level. The bars underneath are hourly snow (teal) and rain (red). Beyond five days the line is dotted for lower confidence.

| Control | What it does |
| --- | --- |
| Drag the chart | Moves through time; the scene, number and details follow |
| NOW | Looks back over the last 72 hours |
| 24H, 3D, 7D | Forecast ranges |
| 14D | Extended range, available once the resort's detailed forecast has loaded |
| Play | Runs through the range in 20 seconds and loops |
| Arrow keys | Step one hour when the chart has focus |

The selected time is shown in the resort's local time. The line under it gives the depth story, for example "Depth 132 cm → 148 cm · 8 cm lost to settling". New snowfall and total depth are reported separately because fresh snow settles and melts.

### Snow report and webcams

Two buttons under the timeline open the resort's snow report and webcams in a new tab. Nine resorts link straight to the resort's own page; the rest open a web search. Each button says which. The app does not show reports or camera images itself.

### Details

| Section | Contents |
| --- | --- |
| Snow on the mountain | A Summit, Mid-mountain or Base switch that the scene and chart follow; depth, temperature and estimated surface at each level; new snow over the past 24, 48 and 72 hours; the weather model's own 7-day snowfall figure |
| Mountain weather | Base, mid and summit temperature, freezing level, wind, gusts, visibility, snow-to-liquid ratio and wet-bulb temperature |
| Ride score | The 0 to 100 score and the ride style it is for |
| Lifts, terrain and webcams | Not connected; links only |
| Snowfall history | Model snowfall per day for the last 31 days |
| Confidence and freshness | Confidence for the selected time, age of the forecast, model elevation, resort time zone |

## Snow scene

The scene shows snow depth at the selected time using a conifer, a snowboarder and a penguin, all drawn to one scale in centimetres.

### What is fixed and what moves

- **The tree** is rooted in the ground and never moves. It is 20 m tall, so rising snow covers the trunk, then the branches.
- **The snowboarder** (180 cm) and **the penguin** (about 48 cm) always stand on the snow surface.
- **The ground** is a fixed band of earth at zero.

### Snow layers

| Layer | Meaning |
| --- | --- |
| Solid snow | Model snow depth at the selected time |
| Dashed line | Depth now, shown when looking at another time |
| Brighter top band | Snow above the "now" line when the pack is forecast to grow |
| Faint layer | Where the pack is now, when it is forecast to shrink |

### Ruler

The ruler on the right uses the same scale as everything else, so camera movement cannot change a measurement. A label sits on the snow surface, a dashed "now" label marks current depth, and when the ground is out of frame a note says how far below it is. Units follow Settings: cm and m, or in and ft.

### Camera

| Snow depth | Camera |
| --- | --- |
| Up to about 0.4 m | Tight view, about 2.8 m tall, rider about two thirds of the frame |
| Up to 6 m | Widens just enough to keep both the ground and the rider's head in view |
| 6 to 12 m | Pans up; the ground leaves the frame |
| Above 12 m | Zooms out to reveal the tree top; the rider can stand above a buried tree |

Tall, narrow frames use a wider view so the tree, rider, penguin and ruler fit side by side.

### Rider and penguin

| Condition at the selected time | What changes |
| --- | --- |
| Rain, or precipitation on a wet, slushy or mixed surface | Yellow shell with the hood up |
| Snowing 1 cm an hour or more | Puffy jacket and face covering |
| Warmer than 3 °C | Light jacket, goggles up |
| Otherwise | Orange jacket, goggles down by day |
| Colder than −12 °C | Face covering; the penguin wears a scarf below −10 °C |
| Gusts over 45 km/h | Braced lean into the wind |
| Dry or deep powder, 15 cm or more fresh, powder score 85 or more | Board held overhead; the penguin hops |

Celebration depends on fresh snow and score, never on total depth. The penguin walks around and returns to a spot just right of the board, blinks and glances, looks up when it snows and sits at night.

### Weather and snow look

The sky follows day, twilight and night at the resort, with a sun, moon and stars, clouds by cloud cover, snow or rain particles by precipitation rate, wind tilt, and haze when visibility drops under 3 km. The snow's colour and surface follow the estimated quality: bright and softly mounded for powder, darker and flatter for heavy or wet snow, blue with highlights for ice, muted with puddles for slush.

With reduced motion turned on in the device settings, the scene is drawn still.

## Snow quality estimate

Snow quality is an estimate computed in the app from model weather, not a resort report, and every place it appears says so. The app walks each forecast hour by hour from three days ago and tracks three things: fresh snow, surface wetness and whether a wet surface has refrozen.

**New snow.** Open-Meteo reports snowfall at a fixed 7:1 ratio to water. The app converts it back to water and applies a temperature-based snow-to-liquid ratio instead:

- Warmer than −2 °C, the ratio falls by 2 for each degree, reaching 8:1 at 0 °C.
- Colder than −2 °C, it rises by 0.6 for each degree from 12:1.
- It is held between 3:1 and 18:1, and cut by up to a quarter as wind rises from 25 to 60 km/h.

This usually gives a higher total than the provider's figure in cold weather, so the Forecast screen shows both.

**Surface state.** Fresh snow settles by 1.5% an hour. Rain and temperatures above 0.5 °C wet the surface. A wet surface that drops below −1 °C becomes a crust, which 3 cm of new snow covers again.

The first matching row decides the class:

| Class | Rule |
| --- | --- |
| Mixed precipitation | Rain and snow in the same hour, or freezing rain or drizzle |
| No modeled snow cover | Model depth under 1 cm and under 0.5 cm of fresh snow |
| Slush | Surface wetness high: sustained thaw or rain |
| Wet snow | Surface moderately wet, or 4 cm or more of fresh snow that fell at a ratio under 8.5:1 |
| Heavy powder | 4 cm or more fresh, ratio 8.5:1 to 12.5:1 |
| Deep powder | 25 cm or more fresh, ratio 12.5:1 or higher |
| Light, dry powder | 4 cm or more fresh, ratio 12.5:1 or higher |
| Icy or refrozen | A refrozen crust not yet buried |
| Packed powder | Snow fell within the last 96 hours, or at least 1 cm of fresh snow remains |
| Hardpack | None of the above |

Two limits follow from the method. The walk starts three days back, so a thaw or storm before that is unknown to it. Wet-bulb temperature is calculated and displayed, but the classes use air temperature, rain and snowfall.

## Ride score

The ride score is a 0 to 100 rating of conditions for one riding style at the selected time. It starts from a base value for the estimated surface, then subtracts for wind, visibility, cold and rain.

| Estimated surface | Powder | Groomers | Carving | Park |
| --- | --- | --- | --- | --- |
| Light, dry powder | 95 | 80 | 70 | 65 |
| Deep powder | 100 | 65 | 50 | 45 |
| Heavy powder | 80 | 70 | 60 | 60 |
| Wet snow | 50 | 55 | 50 | 70 |
| Packed powder | 55 | 95 | 90 | 85 |
| Hardpack | 35 | 75 | 90 | 65 |
| Icy or refrozen | 15 | 35 | 45 | 25 |
| Slush | 25 | 40 | 30 | 75 |
| Mixed precipitation | 20 | 25 | 20 | 25 |
| No modeled snow cover | 0 | 0 | 0 | 0 |

| Condition | Points off |
| --- | --- |
| Gusts over 35 km/h | 0.8 per km/h above 35, up to 30, multiplied by wind sensitivity |
| Visibility under 3 km / 1 km / 200 m | 5 / 12 / 22 |
| Colder than −22 °C | 10 |
| Rain falling | 15 |

The style is chosen in the Ride score section of a forecast or in Settings. Wind sensitivity, in Settings, runs from 0 (ignore wind) to 2 (double the penalty).

## Favorites and rankings

### Where to ride

Opened from the Explore map. Each list shows its top five from every resort with a forecast, using mid-mountain data. A list with no qualifying resort says so.

| List | A resort qualifies when | Ranked by |
| --- | --- | --- |
| Best powder today | Surface is a powder class and the powder score is 50 or more | Score plus fresh snow |
| Biggest upcoming storms | Some 24-hour stretch in the next 7 days brings 10 cm or more | Largest 24-hour total |
| Most snow this week | At least 1 cm estimated over the next 7 days | Total |
| Best resorts nearby | One of the 12 resorts closest to the home location | Your ride score now |
| Best upcoming riding conditions | Best 10:00 local score in the next 7 days is 60 or more | That score |

### Favorites tab

- **Favorites.** Each saved resort with new snow for the next 3 days, model depth and estimated surface.
- **Powder days ahead.** Mornings in the next 7 days at your favorites with a powder surface, a powder score of 50 or more and at least 8 cm of fresh snow on top.
- **Compare.** Your first five favorites side by side at mid-mountain, right now.
- **Snowfall alerts.** Rules set with the bell on a forecast: at least a chosen amount within 24 hours, 48 hours, 72 hours or 7 days. Each shows whether the current forecast would trigger it. Rules are checked when the app loads data, so there is no notification while the site is closed.

Everything saved lives in the browser's local storage. Clearing site data, or using another browser or device, starts fresh.

## Compare (0.04)

Up to four resorts side by side. Add them with **+ Compare** on the map card, the compare button on the forecast screen,
the **+** beside search results and rankings, **Compare favorites** on the Favorites tab, or **Add resort** on the
Compare tab (favorites, recently viewed, most snow, or search).

- Each column has a miniature snow scene. All scenes use one vertical scale, set by the deepest snow among them, so
  1 m always looks taller than 30 cm.
- One timeline drives every column: Now, 24H, 3D, 7D, 14D (when all four have 16-day data). Scrubbing uses data already
  in memory and never downloads.
- **Same moment** shows every resort at the same instant. **Same local time** shows each resort at the same wall-clock
  time as the first column (for example 9:00 at each).
- Metrics are grouped: Snow conditions, Weather, Mountain operations, Travel. A value Waddle has no source for says
  **Not connected** or **Not available**; it is never shown as zero, open or normal. Lift and run counts are what is
  mapped in OpenStreetMap.
- Reorder with ‹ ›, remove with ×, tap a name to replace it. **Save** keeps the set on this device; **Share link** copies
  an address that opens the same comparison.

### Recommendations

Deterministic, computed in the browser. Each category is normalized across the compared resorts (best = 1, worst = 0),
then weighted. Default weights: snow quality 30%, fresh snowfall 25%, available terrain 15%, wind 10%, visibility 10%,
travel 10%; sliders change them and the shown percentages always total 100%. A category missing for any resort is left
out for all (terrain is always missing: no live feed) and its weight is shared among the rest. Closed areas are excluded.
Official advisories at warning or above are listed separately. Scores are not safety ratings.

## World directory (0.04)

4,813 named ski areas with coordinates, from OpenSkiMap / OpenStreetMap (ODbL). The map clusters them; Filters can
hide types (alpine resorts, local hills, Nordic, indoor) or show closed areas. Search accepts typos, other scripts and
transliterations. At local zoom the map draws mapped runs (coloured by difficulty) and lifts. The forecast screen's
**About this ski area** shows mapped lifts, runs, difficulty split, website and other names, with the source.

### When forecasts load

| Situation | Loaded |
|---|---|
| App opens | Waddle's 144 original resorts, favorites, compared and last 8 viewed (as in 0.03) |
| Map zoomed into a region | Up to 40 of the largest visible resorts, once the map stops |
| Resort opened or compared | Three levels, 16 days |
| Timeline moved | Nothing |

Opened from a file on your computer (not the website), the directory can't load and the app falls back to the 144
original resorts.

## Advisories (0.03)

Waddle collects warnings, road chain controls and avalanche danger for each resort and shows them in one list.

### Severity
| Colour | Level | Meaning |
|---|---|---|
| Green | Normal | A source answered and reported nothing active (for example R-0, no chain controls). |
| Yellow | Advisory | Be aware: minor alerts, light chain controls (R-1), moderate forecast notices. |
| Orange | Warning | Plan around it: R-2 chains, Severe NWS alerts, avalanche danger 3, predicted heavy snow or strong wind. |
| Red | Critical | R-3 / highway closed, Extreme NWS alerts, avalanche danger 4–5 or an avalanche warning. |
| Gray | Unavailable | A source failed, a copy is older than its refresh time, or there is no feed (resort operations). |

Missing or failed data is never shown as green. An item that has expired, or a road that has reopened, does not
mean conditions are safe; the sheet says so.

### Sources
- **National Weather Service** (US resorts): `api.weather.gov/alerts/active?point=lat,lon`. Refreshed every 10 min.
- **Caltrans chain controls** (12 California resorts): district JSON feeds, control points on the mapped routes
  within 80 km. Times are Pacific. Refreshed every 5 min.
- **Avalanche.org** (US resorts inside a forecast zone): map layer of current danger. Regional, backcountry only.
- **Forecast notices** (all resorts): rules on the model forecast in `forecastNotices()`. Thresholds: snowfall
  15 cm / 24 h (warning 30), gusts 60 km/h (warning 80), −20 °C (warning −28), freezing-rain weather codes,
  rain on a snowpack, snow with strong gusts, a 12 °C swing within 12 h.

### Where they show
Forecast pill (follows the selected time), advisory sheet, timeline bars, map flags and filter, Favorites.

### Adding a source
Add an entry to `Providers` in `js/advisories.js` with `applies(r)`, `ttl` and `async load(r)` returning items in
the shape above. On failure, return `unknown(...)` so the gap shows as gray.

## Data

| Source | Used for | When it loads |
| --- | --- | --- |
| [Open-Meteo forecast API](https://open-meteo.com/en/docs) | All weather | Overview on load: mid-mountain, hourly, 3 past and 8 forecast days, 35 resorts per request, 5 requests. Detail when a forecast opens: base, mid and summit, 3 past and 16 forecast days, plus 31 days of daily snowfall. |
| Mapzen Terrain Tiles on AWS Open Data | Map terrain | As the map is panned and zoomed |
| Natural Earth 1:50m, bundled | Borders, state lines, lakes, rivers | With the page |

Forecast responses are cached in the browser for 60 minutes. An open tab refetches once its data is over an hour old.

| Shown in the app | Where it comes from |
| --- | --- |
| Temperature, wind, gusts, visibility, cloud, freezing level, snow depth, snowfall history, the model's own 7-day figure | Open-Meteo values, converted to the chosen units |
| New-snow totals, snow-to-liquid ratio, wet-bulb, surface class, ride score, confidence label | Computed in the app |
| White terrain and trees on the map | Illustration, not data |
| Resort coordinates and elevations | A hand-curated list of approximate reference values, not checked resort by resort |
| Snow report and webcam links | Checked against the resort's own site for nine resorts; web searches for the rest |
| Lifts, terrain, official reports, camera images | Not connected |

A missing value shows as a dash. If the weather service cannot be reached, the app says so and shows no weather; it contains no placeholder data. If terrain tiles cannot be loaded, the map stays flat and says so in its corner.

Model grid cells are several kilometres wide, so real slopes can differ from the model, snow depth most of all. Open-Meteo's free tier is for non-commercial use with daily call limits; check its terms before adding ads, subscriptions or heavy traffic.

> **0.05:** the screens, map and build described here changed. Read `docs/design-system.md`, `docs/map-markers.md` and `docs/v0.05-report.md` first. The app is built from `src/` with `node build.mjs`; never edit `index.html` by hand.

## Code

The app is plain JavaScript in six files that share one global object, `SA`, with d3 for the map projection and zoom and topojson-client for outlines. There is no framework.

| File | Holds |
| --- | --- |
| `js/resorts.js` | The resort list, region boxes and the checked snow-report and webcam links |
| `js/core.js` | Units, local storage, cache, the weather-provider registry, the Open-Meteo provider, the snow model and the data loader |
| `js/map.js` | Shared view state, terrain tile shading, the Explore map and its markers |
| `js/scene.js` | The snow scene: camera, tree, rider, penguin, snow layers, particles, ruler |
| `js/forecast.js` | The Forecast screen: header, scene host, chart, details |
| `js/app.js` | Render loop, tabs, search, filters, rankings, favorites, alerts, settings |
| `index.html` | Markup and all CSS |
| `data/` | Country outlines at two levels of detail, and states, lakes and rivers |
| `tools-features.mjs` | Rebuilds the states, lakes and rivers file from Natural Earth GeoJSON |

Data moves in one direction:

1. A provider fetches forecasts and returns normalized series.
2. `Snow.derive` adds the computed arrays to each series: wet-bulb, ratio, estimated new snow, fresh snow on the surface, surface class, rain-on-snow and thaw flags.
3. Views sample a series at the selected time with `Snow.at`, `Snow.sum` and `Snow.nearest`, then draw.

### Normalized series

Every view reads this shape and nothing provider-specific. Hour `i` covers the 60 minutes ending at `t0 + i × 3600`. A missing value is `null`.

| Field | Meaning and unit |
| --- | --- |
| `provider`, `lat`, `lon`, `elevation` | Source and model point; elevation in m |
| `fetchedAt`, `utcOffset`, `t0`, `n` | Fetch time in ms; resort offset in s; first hour in unix seconds; hour count |
| `temp`, `rh` | °C; % |
| `precip`, `rain`, `snow` | mm; mm; cm as the provider reports it |
| `depth` | Snow depth in cm |
| `code`, `cloud`, `vis` | WMO weather code; %; m |
| `wind`, `wdir`, `gust` | km/h; degrees the wind comes from; km/h |
| `fl`, `day` | Freezing level in m; 1 for day, 0 for night |

### Adding a weather provider

1. Call `SA.Providers.register({...})` with `id`, `name`, `attribution`, `maxForecastDays` and `maxPastDays`.
2. Implement `fetchHourly(points, {pastDays, forecastDays})`, returning one normalized series per point in the same order.
3. Implement `fetchDailySnow(point, {pastDays})`, returning `{day, snow, utcOffset}` with days in unix seconds and snowfall in cm.
4. Switch to it with `SA.Providers.use(id)`.

If the new provider does not report snowfall at Open-Meteo's 7:1 ratio, adjust the water-equivalent conversion in `Snow.derive`, which divides `snow` by 7.

### Scene geometry

`Scene.cameraFor(depth, minViewHeight)` returns the view's bottom edge and height in centimetres. Every element, including the ruler, is placed through the same two mapping functions built from that view, which is what keeps measurements exact. `Scene.tickStep` picks ruler spacing for the view height and unit system.

## Build, test and deploy

The live site is a single file, `waddle/index.html`, on the `main` branch of the public repository `deagany/deagany.github.io`. GitHub Pages serves whatever is on `main`, so pushing a new copy of that file is the whole deployment.

| Address | What is there |
| --- | --- |
| `/waddle/` | Waddle 0.04.1 |
| `/driftline-v2/` | A redirect to `/waddle/` |
| `/driftline/` | Version 0.01, unchanged |

### Run locally

1. Unzip the source and run `npm install`.
2. Serve the folder, for example with `python3 -m http.server`, and open `index.html`.

### Build

`node build.mjs` writes `dist/waddle.html`, about 2.2 MB, with the libraries, map outlines and all six scripts inlined.

### Test

| Command | Checks |
| --- | --- |
| `node test/model.test.js` | The snow model against fixed scenarios |
| `node test/scene.test.js` | Camera and ruler geometry for depths from 0 to 30 m |
| `python3 test/run.py dist` | The built page in Chrome at desktop and phone sizes, light and dark: map, tile alignment, preview, forecast, playback, details, favorites, alerts, filters, settings, search. Needs Playwright. |
| `python3 test/run.py offline` | The messages shown when the weather and terrain services are unreachable |

The browser tests feed stand-in weather and stand-in elevation tiles. That synthetic data exists only in `test/run.py`. No automated test calls the live services.

### Deploy a change

1. Run the tests, then `node build.mjs`.
2. Copy `dist/waddle.html` over `waddle/index.html` in a clone of `deagany/deagany.github.io`.
3. Commit and push to `main`.
4. Wait about a minute for GitHub Pages, then reload the site and confirm the map status reports a live forecast.

## Known limits

| Area | Current state |
| --- | --- |
| Native apps | No iPhone app, Apple Watch app, widgets or complications |
| Resort feeds | No lift status, open terrain, official snow reports or camera images; links only |
| Resort list | 144 hand-picked resorts with approximate coordinates and elevations; no OpenStreetMap import |
| Direct links | Nine resorts have checked report links; four of those also have checked webcam links |
| Map terrain | Never tested against the live tile service by the builder; state lines for nine countries only; no internal borders for Europe or Japan |
| Map snow and trees | Illustration by rule, not snow or land-cover data |
| Weather layers | Per-resort markers only; no gridded snowfall, temperature or wind fields |
| Providers | Open-Meteo only |
| Accounts and sync | None; saved items live in one browser |
| Alerts | Checked when the app loads data; no push, email or background checks |
| Haptics | Only on browsers that support vibration, which excludes iPhone Safari |
| Snow model | Tuned by reasoning and unit tests, not validated against measured snowfall or resort reports |
| Loading | Every visit fetches all 144 resorts; adding thousands would need loading by map view |

## Version history

| Version | Date | Summary |
| --- | --- | --- |
| 0.02 | 20 December 2026 | Renamed to Waddle. Snow scene with tree, rider, penguin, camera and ruler. Three tabs. Forecast chart. Illustrated terrain map with state lines. Light and dark. Nine more California and Nevada resorts. Snow report and webcam links. |
| 0.01 | 19 December 2026 | First version, as Driftline: map with time scrubbing, mountain cross-section, discovery lists, compare, alerts. |

`CHANGELOG.md` lists every change in 0.02.
