/* Builds index.html from src/. No dependencies: node build.mjs
   Styles, scripts and the coarse world outline are inlined; the finer map files in data/map load on demand. */
import fs from 'node:fs';
const r = f => fs.readFileSync(new URL(f, import.meta.url), 'utf8');
const js = ['js/config', 'vendor/d3', 'vendor/topojson', 'js/icons', 'js/resorts', 'js/regions', 'js/core', 'js/world', 'js/map', 'js/advisories', 'js/scene', 'js/forecast', 'js/compare', 'js/app', 'js/explore', 'js/discover', 'js/favorites', 'js/main'];
const inline = `window.SA=window.SA||{};SA.INLINE={"countries-110m":${r('data/map/countries-110m.json').trim()}};`;
const tag = s => { if (/<\/script/i.test(s)) throw new Error('script contains a closing tag'); return `<script>${s.trim()}</script>`; };
const css = r('src/app.css').replace(/\/\*[\s\S]*?\*\//g, '').replace(/\s*\n\s*/g, '\n').trim();
const scripts = js.flatMap(f => f === 'js/icons' ? [tag(inline), tag(r(`src/${f}.js`))] : [tag(r(`src/${f}.js`))]).join('\n');
const out = r('src/index.html').replace('<!--CSS-->', () => `<style>\n${css}\n</style>`).replace('<!--JS-->', () => scripts);
fs.writeFileSync(new URL('index.html', import.meta.url), out);
console.log('index.html', Math.round(out.length / 1024) + ' KB');
