/* Builds data/map/context.json (lakes, cities, towns, ranges, highways near ski areas) from Natural Earth 1:10m GeoJSON.
   Usage: node tools-map.mjs <folder with ne_10m_*.geojson>. Natural Earth is public domain. */
import fs from 'node:fs';
const dir = process.argv[2], rd = f => JSON.parse(fs.readFileSync(`${dir}/${f}.geojson`, 'utf8')).features;
const D = JSON.parse(fs.readFileSync('data/world/directory.json', 'utf8')), c = Object.fromEntries(D.columns.map((k, i) => [k, i]));
const near = new Set(); // 0.5° cells within ~1° of a downhill ski area
for (const r of D.rows) if (r[c.status] !== 'p' && 'ah'.includes(r[c.kind])) for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) near.add(Math.floor(r[c.lat] * 2 + a) + ',' + Math.floor(r[c.lon] * 2 + b));
const isNear = ([x, y]) => near.has(Math.floor(y * 2) + ',' + Math.floor(x * 2));
const q = p => p.map(v => Math.round(v * 1000) / 1000);
function simp(pts, tol) { // Douglas-Peucker
  if (pts.length < 3) return pts; let m = 0, k = 0; const [a, b] = [pts[0], pts.at(-1)], dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy);
  for (let i = 1; i < pts.length - 1; i++) { const d = L ? Math.abs(dy * (pts[i][0] - a[0]) - dx * (pts[i][1] - a[1])) / L : Math.hypot(pts[i][0] - a[0], pts[i][1] - a[1]); if (d > m) { m = d; k = i; } }
  return m > tol ? simp(pts.slice(0, k + 1), tol).slice(0, -1).concat(simp(pts.slice(k), tol)) : [a, b];
}
const ring = (r, t) => { const h = r.length >> 1; return simp(r.slice(0, h + 1), t).slice(0, -1).concat(simp(r.slice(h), t)).map(q); };
const lakes = [];
for (const f of rd('ne_10m_lakes')) { const g = f.geometry; if (!g) continue; const P = g.type === 'MultiPolygon' ? g.coordinates : [g.coordinates];
  for (const p of P) { const xs = p[0].map(a => a[0]), ys = p[0].map(a => a[1]), w = Math.max(...xs) - Math.min(...xs), h = Math.max(...ys) - Math.min(...ys); if (!p[0].some(isNear) && w < 1) continue;
    lakes.push([f.properties.name || '', f.properties.scalerank, p.filter((_, i) => i === 0 || w > 1).map(r => ring(r, w > 1 ? 0.012 : 0.0025)).filter(r => r.length > 3)]); } }
for (let i = lakes.length - 1; i >= 0; i--) if (!lakes[i][2].length) lakes.splice(i, 1);
const cities = rd('ne_10m_populated_places_simple').map(f => ({ p: f.properties, g: f.geometry.coordinates })).filter(o => o.p.scalerank <= 3 || isNear(o.g))
  .map(o => [o.p.name, ...q(o.g), o.p.scalerank]).sort((a, b) => a[3] - b[3]);
const ranges = rd('ne_10m_geography_regions_polys').filter(f => /range|mtn/i.test(f.properties.FEATURECLA || f.properties.featurecla || '')).map(f => {
  const P = f.geometry.type === 'MultiPolygon' ? f.geometry.coordinates : [f.geometry.coordinates], r = P.reduce((a, b) => a[0].length > b[0].length ? a : b)[0]; let x = 0, y = 0; r.forEach(p => { x += p[0]; y += p[1]; });
  const pr = f.properties; const nm = (pr.NAME_EN || pr.name_en || pr.NAME || pr.name || '').replace(/\b([A-Z])([A-Z]+)\b/g, (_, a, b) => a + b.toLowerCase()); return [nm, ...q([x / r.length, y / r.length]), pr.SCALERANK ?? pr.scalerank]; }).filter(r => r[0]);
const roads = []; for (const f of rd('ne_10m_roads')) { const pr = f.properties, g = f.geometry; if (!g || pr.scalerank > 7 || !/Major Highway|Beltway|Secondary Highway/.test(pr.type)) continue;
  for (const l of g.type === 'MultiLineString' ? g.coordinates : [g.coordinates]) { if (!l.some(isNear)) continue; const s = simp(l, 0.01).map(p => p.map(v => Math.round(v * 100) / 100)); if (s.length > 1) roads.push([pr.scalerank, s.flat()]); } }
const water = [['Pacific Ocean', -150, 38], ['Atlantic Ocean', -40, 38], ['Indian Ocean', 78, -22], ['Tasman Sea', 160, -38], ['Sea of Japan', 134.5, 40.2], ['Mediterranean Sea', 17, 35.2], ['Norwegian Sea', 2, 67], ['Black Sea', 34.5, 43.2], ['Hudson Bay', -85, 59.5], ['Gulf of Alaska', -145, 56.5]];
fs.writeFileSync('data/map/context.json', JSON.stringify({ source: 'Natural Earth 1:10m, public domain', lakes, cities, ranges, roads, water }));
console.log(lakes.length, cities.length, ranges.length, roads.length, (fs.statSync('data/map/context.json').size / 1024 | 0) + ' KB', lakes.filter(l => /Tahoe/.test(l[0])).map(l => l[2][0].length));
for (const k of [lakes, cities, ranges, roads]) console.log(JSON.stringify(k).length / 1024 | 0);
