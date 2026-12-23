# Map markers

Zoom is `zu`: the width of the world in thousands of pixels.

| Level | Zoom | Shows |
|---|---|---|
| 1 Continental | below 5.5 | Circles with the number of ski areas |
| 2 Regional | 5.5 to 24 | Mountain icons; dense spots stay circles |
| 3 Local | above 24 | Pills with the value and unit, name below |
| 4 Selected | any | Ice-blue pill, name, bottom sheet |

A circle is always a count of ski areas and never has a unit. A gray mountain has no forecast loaded; it never shows 0.

## No overlaps

`Map.layout(q)` places every marker for a quarter step of zoom, in map coordinates.

1. Sort: selected, favorites, advisories, resorts with a value, then size.
2. Place each at its true position if its box is free. If a pill does not fit, try the icon.
3. If that does not fit either, join the nearest marker: a circle, or a small +n on the marker (up to three, or any number on a favorite).
4. Add resort names, then place names, wherever room is left.

Boxes are tested at the smallest scale of the step, and zooming in only spreads them, so a settled map has no overlapping markers. Panning reuses the same layout. While the zoom is moving, a step holds until it is clearly passed, which stops flicker.

Controls float above the map, so a marker can pass beneath them; fitting a region and selecting a resort leave room for them.

## Where the map opens

Last position, then the favorites group with the most recently viewed resort, then home, then the ski region for the device's time zone. If location was already allowed, that is refined to the nearest resort. Favorites within 350 km form a group, so California and Japan never share a view.
