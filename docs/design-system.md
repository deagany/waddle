# Waddle design system (0.05)

Tokens live at the top of `src/app.css`. Icons live in `src/js/icons.js`. Map colours (`PAL` in `src/js/map.js`) repeat the tokens because canvas cannot read CSS cheaply.

## Colour roles

| Token | Light | Dark | Use |
|---|---|---|---|
| `--bg` / `--surface` / `--raised` | #f7f9ff / #ffffff / #eef3fc | #0e1330 / #171d40 / #20294d | Page, cards and sheets, quiet controls |
| `--text` / `--muted` | #151d3b / #56627d | #f5f7ff / #aab5d4 | Text. Light muted is darker than the brief's #5f6c87 so it passes on raised surfaces |
| `--accent` | #ff7956 | #ff7956 | Primary action, with dark text on it |
| `--accent-ink` | #c23c17 | #ff8d6f | Coral as a thin icon or star. The base coral is too pale on white |
| `--ice` | #78c9f2 | #8edbff | Selection and snow |
| `--caution` / `--critical` | #b86b00 / #c93434 | #ffc45c / #ff6262 | Advisories, always with an icon or a word |
| `--mtn` / `--mtn-cap` | #4a66b0 / #ffffff | #7f97dc / #eaf7ff | Mountain icon |
| Map land / water / contour | #e5ebf5 / #b9dff5 / #bccadf | #293659 / #10264a / #465578 | Map |

## Scale

- Spacing 4, 8, 12, 16, 20, 24, 32. Radius 10, 16, 24, full.
- Type: Fredoka for names and numbers, Nunito Sans for everything else. Sizes in rem, so they follow the browser's text size.
- Motion: press 100 ms, tabs 180, selection 200, clusters 220, sheets 300. All off with reduced motion.
- Touch: 44 px standard. Star and compare buttons in ranked rows, and arrows in Compare, are 40 px wide.

## Mountains

- **MapMountainIcon** (`SA.MapMountainIcon`): one rounded peak on a 24 × 24 grid with a geometric cap. The same path draws the inline SVG and the map marker. Standalone copy: `assets/svg/map-mountain.svg`.
- **ForecastMountainIllustration** (`src/js/scene.js`): the snow scene, from the Alpine Asset Pack. Sizes stay true: the snowboarder is 180 cm, and the ruler and snow share one scale.
