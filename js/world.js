// 場所、真相の候補、経路探索。座標は地図画像の画素(1画素=0.5km)。
const T = TERRAIN, PX = 0.5, CPX = T.cell / PX;
const MAPW = 2484, MAPH = 1810;
const GRID = (() => {
  const g = new Uint8Array(T.w * T.h); let k = 0;
  for (const r of T.rows) for (const m of r.matchAll(/([a-e])(\d*)/g)) { const n = +m[2] || 1; g.fill('abcde'.indexOf(m[1]), k, k + n); k += n; }
  return g;
})();
const xy = (lon, lat) => ({ x: (lon - T.lon0) / (T.lon1 - T.lon0) * MAPW, y: (T.lat1 - lat) / (T.lat1 - T.lat0) * MAPH });
const cellAt = p => { const i = Math.max(0, Math.min(T.w - 1, p.x / CPX | 0)), j = Math.max(0, Math.min(T.h - 1, p.y / CPX | 0)); return j * T.w + i; };
const kmBetween = (a, b) => Math.hypot(a.x - b.x, a.y - b.y) * PX;
const bearing = (a, b) => (Math.atan2(b.x - a.x, a.y - b.y) * 180 / Math.PI + 360) % 360;
const dir8 = d => Math.round(d / 45) % 8;

// k: 種別 g郡 h韓 r行程の国 b旁国。名と現代の地名は lang/*.json の site にある
const SITES = {
  taiho:{k:'g',lon:125.76,lat:38.50},
  mahan:{k:'h',lon:126.70,lat:36.72},
  naju:{k:'h',lon:126.62,lat:34.98},
  kuya:{k:'r',lon:128.88,lat:35.23},
  tsushima:{k:'r',lon:129.32,lat:34.45},
  iki:{k:'r',lon:129.75,lat:33.76},
  matsuro:{k:'r',lon:129.98,lat:33.44},
  ito:{k:'r',lon:130.24,lat:33.53},
  na:{k:'r',lon:130.43,lat:33.572},
  fumi:{k:'r',lon:130.52,lat:33.575},
  // 旁国二十国(比定地は作者の指定。最後の奴国はチェックポイントの奴国と同じ国とみる)と狗奴国
  shima:{k:'b',lon:130.17,lat:33.6},
  ihaki:{k:'b',lon:130.76,lat:33.335},
  iya:{k:'b',lon:130.68,lat:33.415},
  toki:{k:'b',lon:130.18,lat:33.3},
  mina:{k:'b',lon:130.52,lat:33.325},
  koko:{k:'b',lon:131.79,lat:33.11},
  fuko:{k:'b',lon:130.325,lat:33.34},
  sana:{k:'b',lon:130.26,lat:33.31},
  toso:{k:'b',lon:130.5,lat:33.38},
  sono:{k:'b',lon:129.98,lat:32.92},
  haya:{k:'b',lon:131.55,lat:33.36},
  yoshi:{k:'b',lon:130.39,lat:33.325},
  ki:{k:'b',lon:130.94,lat:33.32},
  usa:{k:'b',lon:131.37,lat:33.52},
  kina:{k:'b',lon:131.6,lat:33.21},
  yamato:{k:'b',lon:130.52,lat:33.17},
  kuji:{k:'b',lon:131.15,lat:33.28},
  hari:{k:'b',lon:130.6,lat:33.47},
  kii:{k:'b',lon:130.52,lat:33.43},
  una:{k:'b',lon:131.58,lat:32.98},
  kunu:{k:'b',lon:130.8,lat:32.985},
  // そのほかの土地(地域名で呼ぶ)
  saito:{k:'b',lon:131.39,lat:32.12},
  makimuku:{k:'b',lon:135.84,lat:34.55},
  kibi:{k:'b',lon:133.83,lat:34.67},
  awa:{k:'b',lon:134.47,lat:34.06},
  kumamoto:{k:'b',lon:130.8,lat:32.75},
  hitoyoshi:{k:'b',lon:130.76,lat:32.22},
  osumi:{k:'b',lon:130.99,lat:31.4},
  satsuma:{k:'b',lon:130.4,lat:31.62},
  nagato:{k:'b',lon:130.93,lat:34.02},
  suo:{k:'b',lon:131.57,lat:34.06},
  izumo:{k:'b',lon:132.78,lat:35.355},
  iyo:{k:'b',lon:132.78,lat:33.84},
  tosa:{k:'b',lon:133.66,lat:33.57},
  tomo:{k:'b',lon:133.36,lat:34.42},
  harima:{k:'b',lon:134.68,lat:34.81},
  naniwa:{k:'b',lon:135.52,lat:34.65},
  owari:{k:'b',lon:136.87,lat:35.22},
};
for (const id in SITES) Object.assign(SITES[id], { id }, xy(SITES[id].lon, SITES[id].lat));
// 船で着く国は、いちばん近い岸辺に寄せる
for (const id of ['taiho', 'kuya', 'tsushima', 'iki', 'matsuro']) {
  const s = SITES[id], c = cellAt(s), ci = c % T.w, cj = c / T.w | 0; let b = null, d = 14;
  for (let j = -13; j <= 13; j++) for (let i = -13; i <= 13; i++) { const n = (cj + j) * T.w + ci + i, l = Math.hypot(i, j); if (l >= d || GRID[n] < 2) continue; if ([1, -1, T.w, -T.w].some(q => GRID[n + q] === 0 || (id === 'taiho' && GRID[n + q] === 1))) { d = l; b = [ci + i, cj + j]; } }
  if (b) { s.x = (b[0] + .5) * CPX; s.y = (b[1] + .5) * CPX; }
}

// 川や海の升目に落ちた国は、いちばん近い陸の升目へ
for (const id in SITES) {
  const s = SITES[id], c = cellAt(s); if (GRID[c] >= 2) continue; let d = 9;
  for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) { const n = c + j * T.w + i, l = Math.hypot(i, j); if (l < d && GRID[n] >= 2) { d = l; s.x = (n % T.w + .5) * CPX; s.y = ((n / T.w | 0) + .5) * CPX; } }
}

// 邪馬台国とする説のある土地。説明は lang/*.json の theory にある
const THEORIES = ['yamato', 'yoshi', 'iya', 'usa', 'saito', 'makimuku', 'kibi', 'awa'];

// ---- 移動。速さは km/日。格子: 0海 1川 2平地 3丘陵 4山地
const SPEED = { sea: [120, 40, 13, 9, 5], land: [0, 12, 13, 9, 5] };
const GN = T.w * T.h, gCost = new Float32Array(GN), gPrev = new Int32Array(GN), gDone = new Uint8Array(GN);
function findPath(a, b, mode) {
  const sp = SPEED[mode], s = cellAt(a); let g = cellAt(b);
  const ok = c => sp[GRID[c]] > 0 || c === s || c === g;
  if (mode === 'land' && GRID[g] === 0 && !b.id) return null;
  gCost.fill(Infinity); gDone.fill(0); gPrev.fill(-1); gCost[s] = 0;
  const H = [s], F = [0], gx = g % T.w, gy = g / T.w | 0, top = sp[0] || sp[2];
  const push = (c, f) => { let i = H.length; while (i) { const p = i - 1 >> 1; if (F[p] <= f) break; H[i] = H[p]; F[i] = F[p]; i = p; } H[i] = c; F[i] = f; };
  const pop = () => { const r = H[0], c = H.pop(), f = F.pop(), n = H.length; if (n) { let i = 0; for (;;) { let k = 2 * i + 1; if (k >= n) break; if (k + 1 < n && F[k + 1] < F[k]) k++; if (F[k] >= f) break; H[i] = H[k]; F[i] = F[k]; i = k; } H[i] = c; F[i] = f; } return r; };
  while (H.length) {
    const c = pop(); if (gDone[c]) continue; gDone[c] = 1; if (c === g) break;
    const cx = c % T.w, cy = c / T.w | 0;
    for (let dy = -1; dy < 2; dy++) for (let dx = -1; dx < 2; dx++) {
      if (!dx && !dy) continue; const nx = cx + dx, ny = cy + dy;
      if (nx < 0 || ny < 0 || nx >= T.w || ny >= T.h) continue;
      const n = ny * T.w + nx; if (gDone[n] || !ok(n)) continue;
      const v = sp[GRID[n]] || 13;
      let w = Math.hypot(dx, dy) * T.cell / v;
      if (mode === 'sea' && (GRID[c] < 2) !== (GRID[n] < 2)) w += .1;       // 舟の乗り降り
      if (gCost[c] + w < gCost[n]) { gCost[n] = gCost[c] + w; gPrev[n] = c; push(n, gCost[n] + Math.hypot(nx - gx, ny - gy) * T.cell / top); }
    }
  }
  if (!gDone[g]) return null;
  const cells = []; for (let c = g; c >= 0; c = gPrev[c]) cells.push(c); cells.reverse();
  const pts = cells.map((c, i) => ({ x: (c % T.w + .5) * CPX, y: ((c / T.w | 0) + .5) * CPX, k: GRID[c] }));
  pts[0] = { x: a.x, y: a.y, k: pts[0].k }; pts[pts.length - 1] = { x: b.x, y: b.y, k: pts[pts.length - 1].k };
  // 海の上は見通しで直線にし、陸と川は角を丸める
  const out = [pts[0]]; let i = 0;
  while (i < pts.length - 1) {
    let j = i + 1;
    if (pts[i].k === 0) while (j + 1 < pts.length && pts[j + 1].k === 0 && clearSea(pts[i], pts[j + 1])) j++;
    out.push(pts[j]); i = j;
  }
  for (let r = 0; r < 2; r++) for (let q = 1; q < out.length - 1; q++) if (out[q].k && out[q - 1].k && out[q + 1].k) out[q] = { k: out[q].k, x: (out[q - 1].x + 2 * out[q].x + out[q + 1].x) / 4, y: (out[q - 1].y + 2 * out[q].y + out[q + 1].y) / 4 };
  let days = 0, km = 0, sea = 0;
  for (let q = 1; q < out.length; q++) {
    const p = out[q], l = kmBetween(out[q - 1], p); p.d = l / (sp[p.k] || 13);
    if (mode === 'sea' && (out[q - 1].k < 2) !== (p.k < 2)) p.d += .1;
    p.boat = mode === 'sea' && p.k < 2; km += l; days += p.d; if (p.boat) sea += p.d;
  }
  return { pts: out, days, km, sea, mode };
}
function clearSea(a, b) {
  const n = Math.ceil(Math.hypot(a.x - b.x, a.y - b.y) / 3);
  for (let i = 1; i < n; i++) if (GRID[cellAt({ x: a.x + (b.x - a.x) * i / n, y: a.y + (b.y - a.y) * i / n })] !== 0) return false;
  return true;
}
// 原文の区間を実際に測った道のり
const legCache = {};
function measureLeg(L) {
  if (!legCache[L.to]) { const a = SITES[L.from], b = SITES[L.to], p = findPath(a, b, L.way === 'walkway' ? 'land' : 'sea'); legCache[L.to] = { km: p.km, br: bearing(a, b) }; }
  return legCache[L.to];
}
const angDiff = (a, b) => Math.abs((a - b + 540) % 360 - 180);
const inSector = (z, p) => { const d = kmBetween(z, p); return d >= z.r0 && d <= z.r1 && (z.half >= 180 || d < 1 || angDiff(bearing(z, p), z.br) <= z.half); };
