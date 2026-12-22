// Waddle 0.04 — configurable cost simulator. Plain ES module: runs in Node (tools/cost_model.mjs),
// in Deno and in the admin dashboard. Every number here is either from a provider's published page
// (with its source) or an ASSUMPTION you can change. Prices that a provider doesn't publish stay null and
// are reported as "not priced", never guessed.

export const DEFAULTS = {
  billingDays: 30,
  // reference scenarios from the 0.04 spec
  baseline: { resorts: 6000, activeResortsPerDay: 300, forecastLocations: 200, refreshesPerDay: 8, hourlyRefreshes: 24 },
  request: { variables: 14, overviewDays: 11, detailDays: 19, detailLevels: 3 },
  provider: {
    name: 'Open-Meteo',
    // https://open-meteo.com/en/pricing (checked 2026-12-21): calls with >10 variables or >14 days count as several
    plans: [
      { name: 'Free (non-commercial only)', monthlyCalls: 300000, dailyCalls: 10000, usd: 0 },
      { name: 'API Standard', monthlyCalls: 1000000, usd: null },
      { name: 'API Professional', monthlyCalls: 5000000, usd: null },
      { name: 'API Enterprise', monthlyCalls: Infinity, usd: null },
    ],
  },
  platform: {
    name: 'Supabase',
    // https://supabase.com/pricing and billing docs (checked 2026-12-21)
    free: { usd: 0, dbMB: 500, egressGB: 5, invocations: 500000, authMAU: 50000, note: 'pauses after 1 week without activity' },
    pro: { usd: 25, dbGB: 8, egressGB: 250, egressPerGB: 0.09, invocations: 2000000, invocationsPerMillion: 2, authMAU: 100000, perMAU: 0.00325, dbPerGB: 0.125 },
  },
  measured: { dbMB: 108, forecastBodyKB: 58, forecastGzipKB: 14 },   // local PostGIS load and a sample response, 0.04 build
  // ASSUMPTIONS about behaviour; change them as real usage arrives
  behaviour: {
    sessionsPerUserMonth: 8, forecastApiCallsPerSession: 5, signedInShare: 0.2,
    // resorts with at least one request on a given day, by monthly active users (hypothetical, capped by directory size)
    activeResortsByMAU: [[100, 60], [1000, 200], [5000, 400], [10000, 600], [50000, 1200], [100000, 1800], [500000, 3000], [1000000, 3500]],
    detailShare: 0.35,            // share of active resorts also opened in full (3 levels, 16 days)
    gridSharing: 1.0,             // resorts per provider cell; 1.0 = no sharing assumed until measured
    refreshesPerDay: 8,           // one refresh per key per 3 h when someone asks (fresh period 60 min, stale 6 h)
  },
  mauLevels: [100, 1000, 5000, 10000, 50000, 100000, 500000, 1000000],
};

export const weight = (vars, days) => Math.max(1, vars / 10) * Math.max(1, days / 14);

export function scenarios(c = DEFAULTS) {
  const b = c.baseline, D = c.billingDays, w = weight(c.request.variables, c.request.overviewDays);
  const rows = [
    ['A', 'Every resort, hourly', b.resorts * b.hourlyRefreshes * D],
    ['B', 'Every resort, 8 refreshes a day', b.resorts * b.refreshesPerDay * D],
    ['C', 'Only resorts someone requested (300/day), 8 refreshes', b.activeResortsPerDay * b.refreshesPerDay * D],
    ['D', 'Shared forecast locations (200), 8 refreshes', b.forecastLocations * b.refreshesPerDay * D],
  ];
  const A = rows[0][2];
  return rows.map(([id, label, lookups]) => ({ id, label, lookups, units: lookups * w, reductionVsA: 1 - lookups / A }));
}

function interp(table, x) {
  if (x <= table[0][0]) return table[0][1];
  for (let i = 1; i < table.length; i++) if (x <= table[i][0]) {
    const [x0, y0] = table[i - 1], [x1, y1] = table[i];
    return y0 + (y1 - y0) * (Math.log(x) - Math.log(x0)) / (Math.log(x1) - Math.log(x0));
  }
  return table[table.length - 1][1];
}

export function projectMAU(mau, c = DEFAULTS, directory = 4813) {
  const B = c.behaviour, R = c.request, P = c.platform, D = c.billingDays;
  const active = Math.min(directory, interp(B.activeResortsByMAU, mau));
  const cells = active / B.gridSharing;
  const overviewUnits = cells * B.refreshesPerDay * D * weight(R.variables, R.overviewDays);
  const detailUnits = cells * B.detailShare * R.detailLevels * B.refreshesPerDay * D * weight(R.variables, R.detailDays);
  const units = overviewUnits + detailUnits;
  const plan = c.provider.plans.find(p => units <= p.monthlyCalls) || c.provider.plans[c.provider.plans.length - 1];
  const invocations = mau * B.sessionsPerUserMonth * B.forecastApiCallsPerSession;
  const egressGB = invocations * c.measured.forecastGzipKB / 1024 / 1024;
  const cacheMB = cells * (1 + B.detailShare * R.detailLevels) * c.measured.forecastBodyKB / 1024 * 2;   // fresh + stale copy
  const dbMB = c.measured.dbMB + cacheMB;
  const authMAU = mau * B.signedInShare;
  const fitsFree = dbMB <= P.free.dbMB && egressGB <= P.free.egressGB && invocations <= P.free.invocations && authMAU <= P.free.authMAU;
  let platformUSD = 0, platformPlan = 'Supabase Free';
  if (!fitsFree) {
    platformPlan = 'Supabase Pro';
    platformUSD = P.pro.usd + Math.max(0, egressGB - P.pro.egressGB) * P.pro.egressPerGB
      + Math.max(0, invocations - P.pro.invocations) / 1e6 * P.pro.invocationsPerMillion
      + Math.max(0, authMAU - P.pro.authMAU) * P.pro.perMAU + Math.max(0, dbMB / 1024 - P.pro.dbGB) * P.pro.dbPerGB;
  }
  const providerUSD = plan.usd;   // null when the provider doesn't publish the price
  return {
    mau, activeResorts: Math.round(active), providerUnits: Math.round(units), providerPlan: plan.name, providerUSD,
    invocations: Math.round(invocations), egressGB: +egressGB.toFixed(1), dbMB: Math.round(dbMB), platformPlan,
    platformUSD: +platformUSD.toFixed(2),
    totalKnownUSD: +(platformUSD + (providerUSD || 0)).toFixed(2), totalComplete: providerUSD != null,
    perUserKnownUSD: +((platformUSD + (providerUSD || 0)) / mau).toFixed(5),
  };
}

export function report(c = DEFAULTS) {
  return { scenarios: scenarios(c), byMAU: c.mauLevels.map(m => projectMAU(m, c)) };
}
