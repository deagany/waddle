# Waddle • Alpine studio
Open index.html in a browser with scene.js beside it. No installation or server needed. Choose weather, lighting and depth, change branch coverage, play the nine-second flip sequence or export the current frame. The preview uses sample inputs and has no network dependencies.

## Files
- svg/ contains transparent individual SVGs, four tree variants and complete forecast scenes. The scene numbers follow Waddle.types in order, starting at zero. Standalone SVGs can be imported into a design editor or used in image tags.
- penguin-wave.png is a separate high-resolution mascot illustration. The smaller animated characters are drawn in code.
- reference/ contains the three original visual direction sheets. The compact vectors simplify the shading and shapes for runtime use.
- scene.js is the editable JavaScript renderer. Run node make.cjs to regenerate the SVG library after edits.

## Integration
Load scene.js as a classic script before your app, or use CommonJS require. Pass a unique alphanumeric id per inline scene to scope gradient names.

    const frame = Waddle.scene({
      id: 'tahoe', time: 'Sunset', type: 'Snow',
      depth: 36, load: 0.6, t: 2, trick: -1
    });

The return value is standalone SVG markup. Use trusted local inputs only. Waddle.types and Waddle.times list available values. Pick lighting from the resort’s local time and solar events. Use total snow depth in inches (visual range 0–120) and a separate illustrative canopy coverage from 0–1. Keep actual new snowfall totals in a text label. A missing measurement should show an unavailable state. The tree is a visual cue, not a calibrated snow gauge.

t is elapsed seconds for particles. Set trick to elapsed seconds from 0 through 9 for the exit and jump, then reset to -1. In the demo the pair returns by a cut. Reduced motion disables automatic movement. The demo redraws markup for simplicity. For production, reuse SVG groups, throttle updates and pause offscreen. The wind, precipitation and lightning are stylized presets. No live API, Rive runtime, time-zone lookup or snowmelt model is bundled.
