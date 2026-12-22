# World ski-area import report

Generated 2026-12-21T18:31:48+00:00 from OpenSkiMap data via openskistats (data branch commit `7522ead`).
This is **geographic coverage** (where ski areas are mapped). It says nothing about which resorts are open today: Waddle has no live lift or terrain feed for any resort.

| Measure | Count |
|---|---|
| Ski areas in the upstream dataset (incl. curated-only) | 6,870 |
| Named | 6,004 |
| Named, located and marked operating | 4,462 |
| Shown in the app (named, located, not proposed) | 4,813 |
| Missing coordinates (not shown) | 1,203 |
| Coordinates taken from lift positions | 688 |
| Missing base or summit elevation | 1,203 |
| No official website listed | 2,790 |
| With mapped lifts | 5,314 |
| With mapped runs | 4,978 |
| Unnamed | 866 |
| Possible duplicate pairs (flagged, not merged) | 44 |
| Sharing lifts with another area (interconnected) | 245 |
| Previously imported, now missing upstream (kept, flagged) | 0 |
| Records needing manual review | 1,275 |

Status: active 5,622, closed 1,025, proposed 51, unknown 172
Type: alpine 2,102, hill 4,652, indoor 26, nordic 90
Waddle's original 144 resorts matched upstream: 143 of 144.

## By continent

| Continent | Ski areas |
|---|---|
| Europe | 4,038 |
| North America | 1,479 |
| Asia | 1,204 |
| South America | 90 |
| Oceania | 48 |
| Africa | 7 |
| Other / unknown | 4 |

## By country (top 40)

| Country | Ski areas |
|---|---|
| United States | 1,069 |
| Japan | 744 |
| Germany | 549 |
| Austria | 407 |
| Canada | 404 |
| Czechia | 367 |
| Switzerland | 349 |
| France | 318 |
| China | 306 |
| Italy | 295 |
| Russia | 266 |
| Poland | 254 |
| Norway | 245 |
| Sweden | 191 |
| Slovakia | 145 |
| Finland | 97 |
| Romania | 74 |
| United Kingdom | 73 |
| Ukraine | 65 |
| Spain | 47 |
| Chile | 44 |
| Argentina | 41 |
| Slovenia | 38 |
| New Zealand | 31 |
| Turkey | 29 |
| Serbia | 28 |
| Bosnia and Herzegovina | 27 |
| Bulgaria | 24 |
| Hungary | 24 |
| Greece | 22 |
| South Korea | 22 |
| Iran | 21 |
| Croatia | 20 |
| Netherlands | 19 |
| Australia | 17 |
| Kazakhstan | 16 |
| Iceland | 14 |
| Kyrgyzstan | 14 |
| Latvia | 11 |
| Georgia | 11 |

## Storage

- Database load files: 47.0 MB
- App directory: 0.7 MB (gzip on the wire is roughly a third)
- App details: 2.6 MB across 73 country files
- App lift and run geometry: 17.5 MB, one file per resort, fetched on demand

## Synchronization cost

Monthly sync downloads the three upstream files (about 110 MB) from GitHub and rewrites the static layers. GitHub and GitHub Pages charge nothing for this at current size; with a database it is one bulk upsert a month (well inside free-tier limits). No weather is requested during an import.

## Known gaps

- 1,203 areas have no coordinates in this export (most come from skimap.org with no mapped runs). OpenSkiMap's own ski_areas.geojson has points for many of them; allowing tiles.openskimap.org would let the importer fill these.
- Elevations come from the runs mapped in OpenStreetMap; where only part of a mountain is mapped they understate the real vertical. For Waddle's original resorts the hand-checked values are kept when the mapped range is far smaller.
- Skiable area (hectares), terrain parks, snowmaking and resort groups are not in the source data.
