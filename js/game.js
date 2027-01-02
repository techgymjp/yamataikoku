import { L, LANGS, code, detect, setLang, t, num } from './i18n.js';
import * as snd from './audio.js';
import * as Fight from './fight.js';
import * as Ads from './ads.js';
import * as Gala from './gala.js';
const $ = id => document.getElementById(id), KEY = 'yamataikoku2', KF = 'yamataikoku.flags', URL0 = 'https://techgymjp.github.io/yamataikoku/';
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), pick = a => a[Math.random() * a.length | 0];
const LITE = matchMedia('(pointer:coarse)').matches || innerWidth < 820, PC = matchMedia('(hover:hover) and (pointer:fine)').matches;
const CREW = ['sei', 'yaku', 'sho', 'soku', 'bu', 'i'], CPS = LEGS.map(l => l.to), SEA = 10, LAND = 30, TOTAL = SEA + LAND, LI_WEI = .434;
let S = null, tab = 'Trip', plan = null, moving = null, paused = false, fast = false, fight = null, pending = null, flags = [], friend = null, V = null, idle = true;
try { flags = JSON.parse(localStorage.getItem(KF)) || []; } catch {}
const ad = f => Ads.app ? Ads.inter().then(f) : f(), REDO = 5;   // 場面の切れ目の全画面広告(アプリだけ)。戦い直しは一度の旅で五回まで
const save = () => { if (S) try { localStorage.setItem(KEY, JSON.stringify(S)); } catch {} };
const load = () => { try { return JSON.parse(localStorage.getItem(KEY)); } catch { return null; } };
{ const m = /[?&]f=(-?[\d.]+),(-?[\d.]+)/.exec(location.search); if (m) { const lon = +m[1], lat = +m[2]; if (lon > T.lon0 && lon < T.lon1 && lat > T.lat0 && lat < T.lat1) friend = { lon, lat, ...xy(lon, lat) }; } }
const total = () => S.sea + S.land, phase2 = () => S.cp >= CPS.length, name = id => L.site[id][0], short = id => name(id).split(/[(（]/)[0].trim(), now = id => L.site[id][1];
const sick = r => S.ill === r, d8 = d => L.dir[dir8(d)];
const slips = o => `<div class="slips" lang="zh-Hant" dir="ltr">${o.split('　').flatMap(s => s.match(/.{1,10}/gu)).map(s => `<i>${s}</i>`).join('')}</div>`;
const fresh = () => ({ sea: 0, land: 0, food: 30, vigor: 100, silk: 12, trust: 40, at: 'taiho', x: SITES.taiho.x, y: SITES.taiho.y, boat: false, ang: Math.PI, cp: 0, been: { taiho: 1 }, seen: { taiho: 1 }, sv: {}, ev: {}, lore: { jo: 1, shishi: 1, keisho: 1 }, track: [[SITES.taiho.x, SITES.taiho.y]], ill: '', jisai: true, read: { dist: 'li', dir: 'any', on: true }, km: 0, last: 0, pir: 0, ban: 0, wseed: Math.random() * 1e6 | 0 });

// ---- 地図の表示。立体(V)が使えないときは平面の地図で描く
const cv = $('map'), cx = cv.getContext('2d'), flat = new Image(); let need = true, dpr = 1;
const VIEW0 = { x: 1240, y: 1000, d: 620, yaw: 0 }, view = { ...VIEW0 };                  // x,y は地図の画素、d は視点までの距離(km)
const fog = document.createElement('canvas'); fog.width = MAPW / 4; fog.height = MAPH / 4; const fx = fog.getContext('2d');
function clearFog(x, y, r = 30) { x /= 4; y /= 4; const g = fx.createRadialGradient(x, y, r * .4, x, y, r); g.addColorStop(0, '#000'); g.addColorStop(1, 'rgba(0,0,0,0)'); fx.globalCompositeOperation = 'destination-out'; fx.fillStyle = g; fx.fillRect(x - r, y - r, 2 * r, 2 * r); if (V) V.fogT.needsUpdate = true; }
function resetFog(on = true) { fx.globalCompositeOperation = 'source-over'; fx.clearRect(0, 0, fog.width, fog.height); if (on) { fx.fillStyle = 'rgba(226,226,203,.5)'; fx.fillRect(0, 0, fog.width, fog.height); } if (V) V.fogT.needsUpdate = true; if (S && on) for (const [x, y] of S.track) clearFog(x, y); need = true; }
let vw = 1, vh = 1; const pxs = () => vh / (2 * view.d * Math.tan(21 * Math.PI / 180)) * PX;
const toS = p => V ? V.project(p.x * PX, p.y * PX) : { x: (p.x - view.x) * pxs() + vw / 2, y: (p.y - view.y) * pxs() + vh / 2, ok: true };
const toM = p => { if (V) { const q = V.pick(p.x, p.y); return q && { x: q.x / PX, y: q.z / PX }; } return { x: (p.x - vw / 2) / pxs() + view.x, y: (p.y - vh / 2) / pxs() + view.y }; };
function fit() { view.d = clamp(view.d, 14, 1050); view.x = clamp(view.x, 0, MAPW); view.y = clamp(view.y, 0, MAPH); need = true; }
let aim = null; const look = (p, d, quick) => { aim = { x: p.x, y: p.y, d: d || view.d }; if (quick) { Object.assign(view, aim); aim = null; } fit(); };
addEventListener('resize', () => Gala.fit(dlg)); function resize() { vw = cv.clientWidth; vh = cv.clientHeight; if (!vw || !vh) return; dpr = Math.min(LITE ? 1.5 : 2, devicePixelRatio || 1); cv.width = vw * dpr; cv.height = vh * dpr; V?.resize(vw, vh); need = true; }
new ResizeObserver(resize).observe(cv);
function zone() {
  const r = S.read, z = { ...SITES.fumi }, u = 1300 * (r.dist === 'li' ? .1 : LI_WEI);
  if (r.dist === 'day') { Object.assign(z, { x: S.x, y: S.y, r0: 0, r1: Math.max(8, (LAND - S.land) * 11) }); } else { z.r1 = u * 1.1; z.r0 = u * .14; }
  z.br = r.dir === 'E' ? 90 : 180; z.half = r.dir === 'any' ? 180 : 45; return z;
}
function drawZone(z) {
  const N = 72, ring = (r, a, b) => Array.from({ length: N + 1 }, (_, i) => { const q = (z.br - z.half + 2 * z.half * (a + (b - a) * i / N)) * Math.PI / 180; return toS({ x: z.x + Math.sin(q) * r / PX, y: z.y - Math.cos(q) * r / PX }); });
  const o = ring(z.r1, 0, 1), i = z.r0 ? ring(z.r0, 1, 0) : [toS(z)]; if ([...o, ...i].some(p => !p.ok)) return;
  cx.beginPath(); o.forEach((p, k) => k ? cx.lineTo(p.x, p.y) : cx.moveTo(p.x, p.y)); if (z.half >= 180) { cx.closePath(); i.forEach((p, k) => k ? cx.lineTo(p.x, p.y) : cx.moveTo(p.x, p.y)); } else i.forEach(p => cx.lineTo(p.x, p.y)); cx.closePath();
  cx.fillStyle = 'rgba(255,221,130,.2)'; cx.fill(); cx.strokeStyle = '#ffe9ad'; cx.lineWidth = 2; cx.stroke();
}
const ink = (s, x, y, z = 15, c = '#fff8e2') => { cx.font = `700 ${z}px "Shippori Mincho","Hiragino Mincho ProN","Yu Mincho",Georgia,serif`; cx.textAlign = 'center'; cx.lineJoin = 'round'; cx.strokeStyle = '#0f2c34'; cx.lineWidth = 4; cx.strokeText(s, x, y); cx.fillStyle = c; cx.fillText(s, x, y); };
function line(pts, c, d, w) { cx.beginPath(); let up = true; for (const p of pts) { const q = toS(p); if (!q.ok) { up = true; continue; } up ? cx.moveTo(q.x, q.y) : cx.lineTo(q.x, q.y); up = false; } cx.strokeStyle = c; cx.lineWidth = w; cx.setLineDash(d); cx.lineJoin = 'round'; cx.stroke(); cx.setLineDash([]); }
function pin(p, s, c) { const q = toS(p); if (!q.ok) return; if (!V) { cx.strokeStyle = '#efe6cf'; cx.lineWidth = 3; cx.beginPath(); cx.moveTo(q.x, q.y); cx.lineTo(q.x, q.y - 34); cx.stroke(); cx.fillStyle = c; cx.fillRect(q.x, q.y - 34, 24, 15); } if (s) ink(s, q.x, q.y + 20, 14, '#ffd9c9'); }
function draw() {
  cx.setTransform(dpr, 0, 0, dpr, 0, 0); cx.clearRect(0, 0, vw, vh);
  if (!V) { const o = toS({ x: 0, y: 0 }), k = pxs(); cx.fillStyle = '#174d70'; cx.fillRect(0, 0, vw, vh); if (flat.naturalWidth) cx.drawImage(flat, o.x, o.y, MAPW * k, MAPH * k); cx.drawImage(fog, o.x, o.y, MAPW * k, MAPH * k); if (S && !idle) { const i = todI(tod()), s = Math.floor(season() + 1e-9) % 4; for (const c of [['rgba(255,190,200,.10)', '', 'rgba(210,110,30,.16)', 'rgba(235,242,250,.30)'][s], ['rgba(255,150,90,.18)', '', '', 'rgba(240,110,50,.24)', 'rgba(8,16,48,.50)'][i]]) if (c) { cx.fillStyle = c; cx.fillRect(0, 0, vw, vh); } } }
  if (friend) pin(friend, S && !S.over ? '' : t('friend'), '#2f6f73');
  if (!S || idle) return;
  if (S.flag) pin(S.flag, '', '#c5402c');
  if (phase2() && S.read.on) drawZone(zone());
  const tr = [...S.track.map(([x, y]) => ({ x, y })), S]; line(tr, 'rgba(15,44,52,.55)', [], 5); line(tr, '#e2553d', [], 2.4);
  if (plan?.path) { line(plan.path.pts, '#0f2c34', [], 6); line(plan.path.pts, '#fff1bd', [8, 6], 3); }
  if (plan && !plan.site) { const q = toS(plan.to); if (q.ok) { cx.beginPath(); cx.arc(q.x, q.y, 7, 0, 7); cx.strokeStyle = '#fff1bd'; cx.lineWidth = 3; cx.stroke(); } }
  const next = CPS[S.cp], taken = [], labels = [], ids = Object.keys(SITES).filter(id => S.seen[id] || CPS.includes(id)).sort((a, b) => (b === next) - (a === next) || (b === plan?.site) - (a === plan?.site) || (b === S.at) - (a === S.at));
  for (const id of ids) {
    const q = toS(SITES[id]); if (!q.ok || q.x < -60 || q.y < -40 || q.x > vw + 60 || q.y > vh + 40) continue;
    const cp = CPS.includes(id), been = S.been[id], n = id === next;
    if (n) { cx.beginPath(); cx.arc(q.x, q.y, 17, 0, 7); cx.strokeStyle = '#ffe9ad'; cx.lineWidth = 4; cx.stroke(); }
    if (!V || view.d > 130 || !been) { cx.beginPath(); cx.arc(q.x, q.y, n ? 8 : 6, 0, 7); cx.fillStyle = been ? '#c5402c' : cp ? '#ffe9ad' : '#fff'; cx.fill(); cx.strokeStyle = '#0f2c34'; cx.lineWidth = 2; cx.stroke(); }
    if (!been && !cp && view.d > 130) continue; labels.push([id, q, cp, been, n]);
  }
  for (const [id, q, cp, been, n] of labels) {
    const s = been || cp ? short(id) : '？', z = n ? 18 : 15; cx.font = `700 ${z}px serif`; const w = cx.measureText(s).width + 8;
    for (const [dx, dy] of [[0, n ? -24 : -13], [0, n ? 36 : 25], [w / 2 + 14, 5], [-w / 2 - 14, 5]]) { const b = [q.x + dx - w / 2, q.y + dy - z, w, z + 4]; if (taken.some(o => b[0] < o[0] + o[2] && o[0] < b[0] + b[2] && b[1] < o[1] + o[3] && o[1] < b[1] + b[3])) continue; taken.push(b); ink(s, q.x + dx, q.y + dy, z, n ? '#ffe9ad' : '#fff8e2'); break; }
  }
  if (!V) { const q = toS(S); cx.beginPath(); cx.arc(q.x, q.y, 10, 0, 7); cx.fillStyle = S.boat ? '#7a4a2a' : '#c5402c'; cx.fill(); cx.strokeStyle = '#fff1cf'; cx.lineWidth = 4; cx.stroke(); }
}
const lead = () => { const p = moving.path.pts, e = p[p.length - 1], l = Math.hypot(e.x - S.x, e.y - S.y) || 1, k = Math.min(l, view.d * .3) / l; return fight ? { x: S.x, y: S.y } : { x: S.x + (e.x - S.x) * k, y: S.y + (e.y - S.y) * k }; };   // 行く手が見えるよう少し先を映す
let idleT = 0, lastF = 0, acc = 0, saveT = 0, uiT = 0;
function frame(n) {
  requestAnimationFrame(frame); if (Ads.app) { if (Ads.isShowing()) { lastF = n; return; } Ads.banner(!!(idle || paused || Fight.state()?.paused || dlg.open && dlg.dataset.k)); } let dt = (n - lastF) / 1000; if (LITE && dt < .03) return; lastF = n; dt = Math.min(dt, .25);
  music(n);
  if (vw < 2) resize(); if (Fight.on()) { if (!paused && !Fight.state().paused) { advance(dt / 60); } if (Fight.on()) { Fight.step(dt); return; } }   // 立ち回りの間は地図を描かず、力を回す
  if (S && !idle && !S.over && !paused && S.run) { advance(dt / 60 * (fast && !dlg.open ? 6 : 1)); if ((saveT += dt) > 5) { saveT = 0; save(); } }
  if (dlg.className === 'gala') return;   // 見せ場の間は地図を描かず、力を回す
  if (idle) { view.yaw += dt * .012; need = true; }
  if (moving && !paused && !ptr.size && !aim) { const k = 1 - Math.exp(-dt * 2), q = lead(); view.x += (q.x - view.x) * k; view.y += (q.y - view.y) * k; need = true; }
  if (aim) { const k = 1 - Math.exp(-dt * 4); if (moving) Object.assign(aim, lead()); for (const a of ['x', 'y', 'd']) view[a] += (aim[a] - view[a]) * k; if (Math.abs(aim.d - view.d) < aim.d * .01 && Math.hypot(aim.x - view.x, aim.y - view.y) < 2) aim = null; need = true; }
  if (V) {
    V.season = S && !idle ? season() : (idleT += dt) / 14; V.tod = S && !idle ? tod() : .2;
    Object.assign(V.v, { x: view.x * PX, z: view.y * PX, d: view.d, yaw: view.yaw });
    if (S) { Object.assign(V.party, { x: S.x * PX, z: S.y * PX, boat: S.boat, ang: S.ang, go: !!moving && !paused, hide: idle }); }
    V.render(dt); if (moving || plan) need = need || view.d < 200;
  }
  if (need) { need = false; draw(); }
}
// 指・マウス・鍵盤
const ptr = new Map(); let drag = 0, two = null;
const rel = e => { const r = cv.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
function pan(a, b) { const p = toM(a), q = toM(b); if (p && q) { view.x += clamp(p.x - q.x, -200, 200); view.y += clamp(p.y - q.y, -200, 200); fit(); } }
cv.addEventListener('contextmenu', e => e.preventDefault());
cv.addEventListener('pointerdown', e => { if (idle) return; cv.setPointerCapture(e.pointerId); ptr.set(e.pointerId, { ...rel(e), r: e.button === 2 }); drag = ptr.size === 1 ? 0 : 99; two = null; aim = null; });
cv.addEventListener('pointermove', e => {
  if (!ptr.has(e.pointerId)) return; const q = ptr.get(e.pointerId), p = { ...rel(e), r: q.r }; ptr.set(e.pointerId, p);
  if (ptr.size === 1) { drag += Math.hypot(p.x - q.x, p.y - q.y); if (drag > 7) { if (p.r) { view.yaw -= (p.x - q.x) * .006; need = true; } else pan(q, p); } }
  else { const [a, b] = [...ptr.values()], o = { d: Math.hypot(a.x - b.x, a.y - b.y), a: Math.atan2(b.y - a.y, b.x - a.x) }; if (two) { view.d *= two.d / o.d; let r = o.a - two.a; if (r > 3) r -= 2 * Math.PI; if (r < -3) r += 2 * Math.PI; if (V) view.yaw += r; fit(); } two = o; }
});
const up = e => { const p = ptr.get(e.pointerId); if (!ptr.delete(e.pointerId)) return; two = null; if (!ptr.size && drag <= 7 && !p.r && e.type === 'pointerup') tap(p); };
cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
cv.addEventListener('wheel', e => { e.preventDefault(); if (idle) return; aim = null; const p = rel(e), a = toM(p); view.d *= Math.exp(e.deltaY * .0014); fit(); if (V) { Object.assign(V.v, { x: view.x * PX, z: view.y * PX, d: view.d }); V.aim(); } const b = toM(p); if (a && b && view.d > 14 && view.d < 1050) { view.x += a.x - b.x; view.y += a.y - b.y; fit(); } }, { passive: false });
cv.addEventListener('keydown', e => { const k = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]; if (k) { const s = view.d * .16, c = Math.cos(view.yaw), n = Math.sin(view.yaw); aim = null; view.x += (k[0] * c + k[1] * n) * s; view.y += (k[1] * c - k[0] * n) * s; fit(); e.preventDefault(); } else if (e.key === 'Enter') tap({ x: vw / 2, y: vh / 2 }); else if (e.key === '+') zoom(.7); else if (e.key === '-') zoom(1.4); });
const zoom = f => look(moving ? S : view, clamp(view.d * f, 14, 1050));
$('zin').onclick = () => zoom(.6); $('zout').onclick = () => zoom(1.65); $('here').onclick = () => { view.yaw = 0; look(S, 60); };
function tap(p) {
  if (!S || S.over || dlg.open) return; let best = null, d = 28;
  for (const id in SITES) if (S.seen[id] || CPS.includes(id)) { const q = toS(SITES[id]), l = Math.hypot(q.x - p.x, q.y - p.y); if (q.ok && l < d) { d = l; best = id; } }
  if (best && best === S.at) { plan = null; tab = 'Trip'; return ui(); }
  if (best) return setPlan(best); const m = toM(p); if (m && m.x > 0 && m.y > 0 && m.x < MAPW && m.y < MAPH) setPlan(null, m);
}
function setPlan(site, to = SITES[site]) {
  const a = { x: S.x, y: S.y }, sea = findPath(a, to, 'sea'), land = findPath(a, to, 'land');
  plan = { site, to, sea: sea && land && sea.sea < .05 ? null : sea, land }; plan.path = plan.sea || plan.land; tab = 'Trip'; ui();
  if (plan.path) { const w = Math.max(Math.abs(to.x - S.x) * PX / Math.max(.5, vw / vh), Math.abs(to.y - S.y) * PX); if ([to, S].some(p => { const q = toS(p); return !q.ok || q.x < 40 || q.y < 90 || q.x > vw - 40 || q.y > vh - 60; })) { const k = clamp(vh / Math.max(80, vh - 130), 1, 1.7), d = clamp((w * 1.9 + 40) * k, 60, 1000); view.yaw = 0; look({ x: (to.x + S.x) / 2, y: (to.y + S.y) / 2 + d * .1 / PX * Math.min(1, 100 / vh * 2) }, d); } }
}

// ---- 時の流れ。一日 = 一分
const rough = d => { const k = Math.floor(d / 4), v = Math.sin((k + 1) * 127.1 + S.wseed) * 43758.5453; return v - Math.floor(v) < .36; };
function addTime(d) {
  const a = Math.floor(total() + 1e-9); if (S.boat) { if (S.sea < SEA && S.sea + d >= SEA) toast(t('seaOver')); S.sea += d; } else { if (S.land < LAND && S.land + d >= LAND) toast(t('landOver')); S.land += d; }
  const n = Math.floor(total() + 1e-9) - a; for (let i = 0; i < n; i++) { if (S.food >= 1) S.food--; else S.vigor -= 8; S.vigor = clamp(S.vigor - (moving ? 1 : 0), 0, 100); } return n;
}
function go(path) { snd.play('tap'); moving = { path, i: 1, k: 0, site: plan.site, days: 0 }; S.at = null; plan = null;
  const sea = path.sea > .25; // 賊の待ち伏せ
  if (sea && S.cp >= 1 && S.pir < 2 && (S.cp === 3 && !S.pir || Math.random() < .3)) moving.foe = path.days * (.35 + Math.random() * .3);
  else if (!sea && path.days > 1 && S.ban < 4 && (S.cp === 4 && !S.ban || Math.random() < .4)) moving.foe = path.days * (.35 + Math.random() * .3);
  look(S, clamp(path.km * .5, 26, 90)); ui(); }
function advance(d) {
  if (d <= 0) return; d = Math.min(d, TOTAL - total()); const day = addTime(d);
  if (moving && !fight) {
    let r = d; const m = moving, P = m.path.pts;
    while (r > 1e-9 && m.i < P.length) {
      const p = P[m.i], q = P[m.i - 1], u = Math.min(r, p.d * (1 - m.k)); m.k = p.d > 1e-6 ? m.k + u / p.d : 1; r -= u; m.days += u; if (S.boat !== p.boat) { S.boat = p.boat; ui(); }
      const x = q.x + (p.x - q.x) * m.k, y = q.y + (p.y - q.y) * m.k; if (Math.hypot(p.x - q.x, p.y - q.y) > .5) S.ang = Math.atan2(p.x - q.x, p.y - q.y); S.km += Math.hypot(x - S.x, y - S.y) * PX; S.x = x; S.y = y;
      const l = S.track[S.track.length - 1]; if (Math.hypot(l[0] - x, l[1] - y) > 12 || (m.k > .9999 && Math.hypot(l[0] - x, l[1] - y) > 3)) { S.track.push([Math.round(x), Math.round(y)]); clearFog(x, y); sight(); }
      if (m.k > .9999) { m.i++; m.k = 0; }
    }
    if (m.i >= P.length) { moving = null; if (m.site) { S.at = m.site; S.boat = false; S.x = SITES[m.site].x; S.y = SITES[m.site].y; pending = m.site; } save(); ui(); }
    else if (m.foe && m.days > m.foe && !dlg.open) { m.foe = 0; ambush(S.boat); }
  }
  if (fight || spoils) { ambience(); return hud(); }   // 戦いとその結果を見る間は、出来事も時間切れも待たせる
  if (total() >= TOTAL - 1e-6) return plantFlag(true);
  ambience();
  hud(); if (S.vigor <= 0 && !fight) return collapse();
  if (dlg.open) return;
  if (pending) { const p = pending; pending = null; return visit(p); }
  if (day && moving) daily();
}
// 波の音と嵐は海の上だけ。川の舟では鳴らさない
const atSea = () => S.boat && !S.over && GRID[cellAt(S)] === 0;
function ambience() { // 春は鳥、夏は蝉、秋は虫、冬は静かに。夜は虫と梟
  const w = atSea(), s = Math.floor(season() + 1e-9) % 4, n = todI(tod()) === 4, k = w ? 'sea' : s === 3 || (n && s === 0) ? 'winter' : n ? 'insect' : s === 1 ? 'cicada' : 'land';
  for (const x of ['sea', 'land', 'cicada', 'insect', 'winter']) snd.loop(x, x === k); }
// 場面の曲: 題・争い・嵐・女王の都・船旅・里・都を探す土地・道。境目で行き来しても替わりすぎないよう、すこし続いてから替える
let gale = false, wantT = '', wantAt = 0;
const theme = () => Gala.GALA[S.at] ? 'c_' + S.at : 'town';
const mood = () => idle ? 'title' : !S ? null : S.over ? 'queen' : fight ? 'war' : gale ? 'squall' : S.at ? theme() : atSea() ? 'voyage' : S.cp >= CPS.length ? 'seek' : 'bgm';
function music(now) { const m = mood(); if (m !== wantT) { wantT = m; wantAt = now + (['title', 'queen', 'war', 'squall'].includes(m) || dlg.className === 'gala' ? 0 : 900); } if (now >= wantAt) snd.tune(m, m === 'queen' ? 3200 : 0); }
// 一日の時刻(0 = 夜明け)と季節(五日で一つ進む)
const SEASON = 5, tod = () => total() % 1, season = () => total() / SEASON, todI = f => f < .07 || f >= .97 ? 0 : f < .28 ? 1 : f < .5 ? 2 : f < .66 ? 3 : 4;
let sk = '', seaS = -1; function skyHud() {
  if (!S) return; const f = tod(), i = todI(f), s = Math.floor(season() + 1e-9) % 4, day = f < .655, k = day ? (f + .02) / .675 : (f - .655) / .345, a = Math.PI * (1 - k), k2 = `${i}${s}${total() | 0}${code}${Math.round(k * 60)}`; SCENE.s = s; SCENE.i = i; if (k2 === sk) return; sk = k2;
  $('orb').setAttribute('transform', `translate(${50 + 38 * Math.cos(a)} ${46 - 34 * Math.sin(a)})`); $('orb').innerHTML = day ? `<circle r="8" fill="${i === 0 || i === 3 ? '#ff9a4d' : '#ffe27a'}"/>` : '<path d="M3-8a8 8 0 1 0 5 12a7 7 0 0 1-5-12z" fill="#f4efd2"/>';
  $('dial').style.background = ['linear-gradient(#5f6f9c,#f0a67e)', 'linear-gradient(#5fa3cf,#cfe6ea)', 'linear-gradient(#3f8fca,#a9d6ea)', 'linear-gradient(#54518a,#f2824a)', 'linear-gradient(#0b1530,#26365e)'][i];
  $('todn').textContent = L.tod[i]; $('sean').textContent = `${L.season[s]}　${t('dayN', { n: Math.min(TOTAL, (total() + 1e-9 | 0) + 1) })}`; $('sky').dataset.s = s;
  if (s !== seaS) { if (seaS >= 0 && !S.over) toast(L.season[s]); seaS = s; ambience(); }
}
function daily() {
  if (atSea() && rough(total()) && Math.random() < .5) return storm();
  if (!S.boat && !S.ill && Math.random() < .07) return illness();
  if (Math.random() < .55) { const l = EVENTS.filter(e => e.w === (atSea() ? 'sea' : S.boat ? '' : 'land') && !S.ev[e.id] && (e.id !== 'jisai1' || (S.jisai && S.been.kuya))); if (l.length) event(pick(l)); }
}
function sight() { for (const id in SITES) if (!S.seen[id] && kmBetween(S, SITES[id]) < 34) { S.seen[id] = 1; sites(); if (!CPS.includes(id)) toast(t('smoke')); } }
const sites = () => { if (V) V.sites = Object.keys(SITES).filter(id => idle || S?.seen[id] || CPS.includes(id)).map(id => ({ id, x: SITES[id].x * PX, z: SITES[id].y * PX })); };
function collapse() {
  const id = Object.keys(S.been).sort((a, b) => kmBetween(S, SITES[a]) - kmBetween(S, SITES[b]))[0]; moving = plan = null; pending = null;
  show({ s: scene('shore', PROP.hut(310, 160, 1) + at('kneel', 120, 184, 1) + at('woman', 210, 184, 1)), h: t('fallT'), p: t('fallP', { p: name(id) }), a: [[t('fallA'), () => { S.boat = false; S.vigor = 45; Object.assign(S, { x: SITES[id].x, y: SITES[id].y, at: id }); S.food = Math.max(S.food, 10); S.silk = Math.max(0, S.silk - 2); addTime(2); S.track.push([S.x, S.y]); look(S, 60); done(); }]] }); S.vigor = 1;
}

// ---- 対話
const dlg = $('dlg'); let onEsc = null; dlg.addEventListener('cancel', e => { e.preventDefault(); onEsc?.(); });
let redoT = 0; function show({ k = '', s = '', h, p = '', o = '', a, low, esc }) {
  onEsc = esc || null; clearTimeout(redoT); dlg.dataset.k = k; dlg.className = low === 'gala' ? low : low ? 'low' : '';
  dlg.innerHTML = `${s}<div class="in"><h2>${h}</h2>${o ? slips(o) : ''}<div>${p}</div><div class="acts">${a.map((x, i) => x[2] || `<button data-i="${i}"${i ? '' : ' class="main"'}>${x[0]}</button>`).join('')}</div></div>`;
  dlg.querySelectorAll('[data-i]').forEach(b => b.onclick = () => { snd.play('tap'); const f = a[b.dataset.i][1]; dlg.close(); f(); });
  if (!dlg.open) dlg.showModal(); dlg.scrollTop = 0; Gala.fit(dlg); dlg.querySelectorAll('canvas[data-fx]').forEach(Gala.run);
}
const done = () => { save(); need = true; ui(); };
const LAB = ['food', 'vigor', 'silk', 'trust', 'days'];
function apply(e = {}) {
  const b = { ...S }; if (e.days) addTime(Math.min(e.days, TOTAL - total()));
  S.food = clamp(S.food + (e.food || 0), 0, 60); S.vigor = clamp(S.vigor + (e.vigor || 0), 1, 100); S.silk = Math.max(0, S.silk + (e.silk || 0)); S.trust = clamp(S.trust + (e.trust || 0), 0, 100);
  return LAB.map(k => { const v = k === 'days' ? e.days || 0 : Math.round(S[k] - b[k]); return v ? `<span>${t(k === 'days' ? 'time' : k)} ${v > 0 ? '+' : '−'}${Math.abs(v)}</span>` : ''; }).join(' ');
}
const learn = k => { if (k && !S.lore[k]) { S.lore[k] = 1; return t('added'); } return ''; };
const by = m => m ? `<small>${t('by', { p: L.crew[m][0] })}</small>` : '';
function event(ev, after = done) {
  S.ev[ev.id] = 1; const E = L.ev[ev.id], town = ev.w === 'town', pic = () => town ? Gala.wrap(ev.s(), ev.id) : ev.s(), s = pic(); if (town) { snd.play('e_' + ev.id); snd.hush(2.6); }
  show({ s, h: E[0], p: E[1], a: ev.a.map((c, i) => [c, i]).filter(([c]) => (!c.m || !sick(c.m)) && S.silk >= -(c.e.silk || 0)).map(([c, i]) => [E[2 + i * 2] + by(c.m), () => { const x = apply(c.e), n = learn(ev.t); show({ s: pic(), h: E[0], p: `${E[3 + i * 2]}<p class="eff">${x}</p><p class="small">${n}</p>`, o: ev.t ? TEXT[ev.t].o : '', a: [[t('go'), after]] }); }]) });
}
function illness() {
  const who = pick(['yaku', 'sho', 'soku', 'bu']); S.ill = who; const s = () => scene('forest', PROP.fire(200, 186, .9) + at('wei', 120, 184, .95, { robe: '#3e6a52' }) + at('guard', 290, 184, .95));
  const r = (txt, e, cure) => () => { const x = apply(e); if (cure) S.ill = ''; show({ s: s(), h: t('sickT'), p: `${txt}<p class="eff">${x}</p>`, a: [[t('go'), done]] }); };
  show({ s: s(), h: t('sickT'), p: t('sickP', { p: L.crew[who][0] }), a: [[t('sickA'), r(t('sickAr'), { days: 1, vigor: 4 }, 1)], [t('sickB'), r(t('sickBr'), { vigor: -5 })]] });
}
function storm() {
  snd.play('storm'); gale = true; if (V) V.storm = true; const g = (sick('bu') ? 1.4 : 1) * (S.jisai ? 1 : 1.3), sea = () => scene('sea', PROP.boat(200, 138, 1.1));
  const r = (txt, e) => () => { const x = apply(e), n = learn('jisai'); gale = false; if (V) V.storm = false; show({ s: sea(), h: t('stormT'), p: `${txt}<p class="eff">${x}</p><p class="small">${n}</p>`, a: [[t('stGo'), done]] }); }, sm = k => `<small>${t(k)}</small>`;
  const a = S.jisai ? [[t('st1') + sm('st1s'), r(t('st1r'), { vigor: -13 * g, trust: 6 })]] : [[t('st4') + sm('st1s'), r(t('st4r'), { vigor: -18 })]]; a.push([t('st2') + sm('st2s'), r(t('st2r'), { food: -6, silk: S.silk ? -1 : 0, vigor: -4 * g })]);
  if (S.jisai && S.been.kuya) a.push([t('st3') + sm('st3s'), () => { S.jisai = false; r(t('st3r'), { vigor: -3, trust: -9 })(); }]);
  show({ s: scene('storm', PROP.boat(200, 136, 1.1) + (S.been.kuya && S.jisai ? at('jisai', 130, 126, .95) : '')), h: t('stormT'), p: S.jisai && S.been.kuya ? t('stormP') : t('stormP2').split(/(?<=[。.।!])\s*/)[0], a });
}

// ---- 賊。戦うなら立ち回り(fight.js)へ
function ambush(boat) {
  S[boat ? 'pir' : 'ban']++; fight = { boat, look: view.d }; fast = false; snd.play('hurt'); view.yaw = 0; look(S, 22); if (V) V.foe = { boat, mode: 'wait', t: 0 }; Fight.KEYS.forEach(k => { new Image().src = `assets/scene/${k}.webp`; }); ui();
  const a = [[t('fFight') + by(sick('bu') ? '' : 'bu'), brawl]]; if (S.silk >= 2) a.push([t('fPay'), () => { const x = apply({ silk: -2, vigor: -2 }); endFight(t(boat ? 'pirT' : 'banT'), t('fPayR'), x); }]);
  a.push([`${t('fRun')}<small>${t('fRunS')}</small>`, () => { if (Math.random() * 110 < S.vigor * .75) endFight(t('fRun'), t('fRunOk'), apply({ vigor: -8 })); else { const x = apply({ vigor: -8 }); show({ low: 1, h: t('fRun'), p: `${t('fRunNg')}<p class="eff">${x}</p>`, a: [[t('fFight'), brawl]] }); } }]);
  show({ low: 1, h: t(boat ? 'pirT' : 'banT'), p: t(boat ? 'pirP' : 'banP'), a });
}
function brawl() { fight.seed ??= Math.random() * 1e9 | 0; const lose = v => endFight(t('fLoseT'), t('fLoseP'), apply({ ...v, silk: -3, food: -5 }));
  const s = Math.floor(season() + 1e-9) % 4;
  Fight.start({ seed: fight.seed, resume: ad, boat: fight.boat, weak: sick('bu'), bg: fight.boat ? 'bg_sea' : `bg_forest${s}`, t, snd, end: (won, hp, hurt) => { const v = { vigor: -5 * hurt }; won ? endFight(t('fWinT'), t('fWinP'), apply({ ...v, silk: 2, food: 6, trust: 5 })) : Ads.canReward() && (S.redo || 0) < REDO ? rematch(() => lose(v)) : lose(v); } });
}
// 負けたとき、広告を最後まで見ると同じ賊ともう一度戦える(アプリだけ)。選ばなければ、しばらくして先へ進む
function rematch(lose) {
  const skip = () => { clearTimeout(redoT); if (dlg.open) dlg.close(); lose(); };
  show({ low: 1, h: t('fLoseT'), p: '<div class="wait"><i></i></div>', a: [[`${t('redo')}<small>${t('redoS', { n: REDO - (S.redo || 0) })}</small>`, async () => { clearTimeout(redoT); if (await Ads.reward()) { S.redo = (S.redo || 0) + 1; brawl(); } else lose(); }], [t('go'), skip]] }); redoT = setTimeout(skip, 12000);
}
let spoils = false; function endFight(h, p, x) { const d = fight?.look; fight = null; spoils = true; if (V) V.foe = null; show({ low: 1, h, p: `${p}<p class="eff">${x}</p>`, a: [[t('go'), () => { spoils = false; look(S, d); done(); }]] }); }

// ---- 国に着く
function visit(id) {
  const first = !S.been[id]; S.been[id] = S.seen[id] = 1; need = true; sites(); look(S, 48); if (!first || !Gala.GALA[id]) snd.play('arrive');
  if (S.ill && first) { S.ill = ''; toast(t('healed')); }
  if (S.jisai && S.been.matsuro && !S.ev.jisai2) return event(JISAI_END, () => { S.been[id] = first ? 0 : 1; visit2(id, first); });
  visit2(id, first);
}
function visit2(id, first) {
  S.been[id] = 1; if (!first) return done(); const i = CPS.indexOf(id); if (i >= 0) return checkpoint(id, i);
  const k = SITES[id].k === 'h', n = k ? '' : learn('bou') || (['naniwa', 'owari', 'usa'].includes(id) ? learn('higashi') : '');
  show({ s: k ? scene('shore', PROP.boat(110, 142, .8) + at('wei', 230, 184, 1, { robe: '#3e6a52' }) + at('wei', 300, 184, 1, { beard: 1 })) : scene('village', PROP.hut(80, 156, 1) + PROP.hut(330, 158, .8) + at('man', 180, 184, 1) + at('woman', 240, 184, 1)), h: t('here2', { p: name(id) }), p: `${t(k ? 'korea' : 'village')}<p class="small">${t('nowIs', { p: now(id) })}</p><p class="small">${n}</p>`, a: [[t('enter'), done]] });
}
const CPSC = { kuya: () => scene('shore', PROP.boat(110, 142, .9) + at('jisai', 200, 184, 1) + at('man', 260, 182, 1) + at('wei', 330, 184, 1, { beard: 1 })), tsushima: () => scene('shore', PROP.pine(330, 130, 1) + PROP.boat(90, 142, .7) + at('man', 190, 184, 1) + at('woman', 250, 184, 1)), iki: () => scene('village', PROP.tower(330, 164, .9) + PROP.hut(80, 156, .9) + at('chief', 190, 184, 1) + at('woman', 250, 184, 1)), matsuro: () => scene('shore', at('diver', 96, 121, .62) + PROP.hut(330, 152, .8) + at('man', 210, 184, 1) + at('woman', 262, 184, 1)), ito: () => scene('village', PROP.store(330, 160, .9) + at('chief', 210, 184, 1.05) + at('spear', 270, 184, 1) + at('wei', 120, 184, 1, { box: 1, beard: 1 })), na: () => scene('village', PROP.store(70, 160, .9) + PROP.hut(330, 158, 1) + PROP.hut(250, 146, .7) + at('chief', 190, 184, 1)), fumi: () => scene('village', PROP.hut(320, 156, 1) + at('man', 120, 184, 1) + at('wei', 210, 184, 1, { scroll: 1 }) + at('wei', 262, 184, 1, { beard: 1 })) };
function checkpoint(id, i) {
  const n0 = S.cp; while (S.cp < CPS.length && S.been[CPS[S.cp]]) S.cp++; learn(id); if (id === 'ito') { learn('sotsu'); learn('tsu'); } if (id === 'kuya') S.food = Math.max(S.food, 30);
  const g = LEGS[i], m = measureLeg(g), x = (id === 'kuya' ? `<p>${t('kuyaX')}</p>` : '') + (id === 'ito' ? `<p>${t('itoX')}</p>` : '') + (n0 === S.cp ? `<p>${t('orderNote', { p: name(CPS[S.cp]) })}</p>` : '');
  const tell = () => show({ s: `<div class="ev">${CPSC[id]()}<canvas data-fx="${Gala.GALA[id].fx[1]}"></canvas></div>`, h: t('arrived', { p: name(id) }), o: TEXT[id].o, p: `${L.text[id][1]}<div class="sum">${t('textLi')} <b>${t(g.yo ? 'li' : 'liX', { n: num(g.li) })}</b>${g.d ? ` ${L.dir[g.d]}` : ''}<br>${t('measured')} <b>${t('km', { n: Math.round(m.km) })}</b>${g.d ? ` ${d8(m.br)}` : ''}<br>${t('expLi', { a: num(Math.round(g.li * .07)), b: num(Math.round(g.li * .1)) })}</div>${x}<p class="small">${t('nowIs', { p: now(id) })}</p>`, a: [[t('enter'), () => S.cp === 7 && !S.ev.p2 ? phaseTwo() : done()]] });
  show({ low: 'gala', s: Gala.html(id, name(id)), h: name(id), a: [[t('go'), tell]] });   // まず見せ場、それから原文
}
function phaseTwo() {
  S.ev.p2 = 1; ['yama', 'toma', 'kunu', 'li'].forEach(learn);
  show({ s: scene('village', PROP.hut(330, 156, .9) + at('wei', 110, 184, 1, { scroll: 1 }) + at('wei', 170, 184, 1, { beard: 1 }) + at('guard', 230, 184, 1)), h: t('p2T'), o: TEXT.yama.o, p: `${t('p2P')}<div class="sum">${t('p2A')}<br>${t('p2B')}</div><p>${t('p2C')}</p>`, a: [[t('p2Go'), whither]] });
}
// 不弥国から先は、読み方ごとに行き先の候補を示す。決めるのは遊ぶ人
const WAYS = [['mina', 'd1'], ['saito', 'd2'], ['usa', 'd3'], ['makimuku', 'd4']];
function whither() { done(); show({ h: t('dirT'), a: [...WAYS.map(([id, k]) => [`${t(k)}<small>${t(k + 's')}</small>`, () => setPlan(id)]), [t('d5'), () => { look(SITES.fumi, 330); done(); }]], esc: () => dlg.close() }); dlg.querySelector('.main')?.classList.remove('main'); }
const survey = id => id === 'kunu' ? L.text.kunu[1] : L.survey[id] || L.survey.other;
// 里や野での行い。絵と、数字の前後を見せる。一日かかるものは夜が過ぎる
// 信の効き目: 40を超えた分だけ市の食と里での休みが増え、HEARから都の話が聞ける
const HEAR = 55, over = () => Math.max(0, S.trust - 40), isle = () => S.at === 'tsushima' || S.at === 'iki', riceX = () => Math.floor((isle() ? 8 : 14) * over() / 120), rice = () => (isle() ? 8 : 14) + riceX(), restX = () => Math.floor(over() / 4), thanks = n => n > 0 ? `<br><span class="small">${t('trP', { n })}</span>` : '';
const told = () => (S.told ||= []), hear = id => { const l = told(); if (l.includes(id)) return l.indexOf(id) + 1; if (l.length > 4 || S.trust < HEAR) return 0; return l.push(id); };
const canBuy = () => S.silk >= 1 && S.food < 60;
function deed(k, s, p, e, more) {
  const b = { ...S }, x = apply(e); if (e.days) { snd.play('night'); snd.hush(4.6); } else snd.play('tap'); hud(); if (S.over) return;
  const row = ['food', 'vigor', 'silk', 'trust'].map(n => [n, Math.floor(b[n]), Math.floor(S[n])]).filter(([, u, v]) => u !== v).map(([n, u, v]) => `<div><dt>${t(n)}</dt><dd><bdi>${u} → <b>${v}</b></bdi></dd></div>`).join('');
  show({ s: `<div${e.days ? ' class="nite"' : ''}>${s}</div>`, h: t(k), p: `${p}<p class="eff">${x}</p>${row ? `<dl class="chg">${row}</dl>` : ''}`, a: [[t('go'), done], more?.()].filter(Boolean), esc: () => { dlg.close(); done(); } });
}
const ACT = {
  survey() { S.sv[S.at] = 1; const id = S.at, n = [, 'meguri', 'kaikei'][Object.keys(S.sv).length - 7]; learn(n); const th = L.theory[id], hr = hear(id);
    show({ s: scene('village', PROP.tower(70, 162, .9) + PROP.store(330, 160, .8) + at('wei', 150, 184, 1, { scroll: 1 }) + at('wei', 210, 184, 1, { robe: '#7a5a2c' }) + at('man', 270, 184, .95)), h: name(id), p: `${survey(id)}${th ? `<div class="sum">${t('resTheory')}<br><b>${th[0]}</b></div><p>${th[1]}</p>` : ''}${hr ? `<div class="sum">${t('hintT')}</div><p>${t('h' + hr)}</p>` : told().length < 5 ? `<p class="small">${t('hintNo', { n: HEAR })}</p>` : ''}<p class="small">${t('nowIs', { p: now(id) })}</p>`, a: [[t('go'), done]] }); },
  walk() { const l = EVENTS.filter(e => e.w === 'town' && !S.ev[e.id]); if (l.length) event(pick(l)); else deed('aWalk', scene('village', PROP.hut(90, 156, 1) + PROP.hut(330, 158, .8) + at('woman', 180, 184, 1) + at('wei', 260, 184, 1)), t('quiet'), { vigor: 3 }); },
  buy() { const poor = isle(), n = rice(), x = riceX();
    deed('aBuy', scene('village', PROP.store(80, 160, 1) + PROP.jars(190, 190) + at('man', 150, 182, .95) + at('woman', 225, 184, .95) + at('wei', 310, 184, 1, { scroll: 1 })), t('buyP') + (poor ? `<br><span class="small">${t('poorRice')}</span>` : '') + thanks(x), { food: n, silk: -1 }, () => canBuy() ? [`${t('aBuy')}<small>${t('aBuyS', { n })}</small>`, ACT.buy] : null); },
  rest() { const ill = S.ill; S.ill = ''; deed('aRest', scene('village', PROP.hut(330, 156, .9) + PROP.fire(200, 190, 1) + at('wei', 120, 184, 1) + at('guard', 270, 184, .95)), t('restP') + (ill ? `<br>${t('restH', { p: L.crew[ill][0] })}` : '') + thanks(restX()), { days: 1, vigor: (ill === 'i' ? 16 : 26) + restX() }); },
  camp() { deed('aCamp', S.boat ? scene('sea', PROP.boat(200, 138, 1.1)) : scene('forest', PROP.fire(200, 188, .9) + at('wei', 120, 184, 1, { robe: '#3e6a52' }) + at('guard', 285, 184, .95)), t(S.boat ? 'campB' : 'campP'), { days: 1, food: 7, vigor: 2 }); },
  bone() { learn('boku'); const d = total(), w = v => t(v ? 'rough' : 'calm'); show({ s: scene('village', PROP.hut(330, 156, .9) + PROP.fire(200, 190, 1) + PROP.bone(200, 150) + at('woman', 120, 184, 1, { cloth: '#efe9d8' }) + at('wei', 280, 184, 1, { beard: 1 })), h: t('boneT'), o: TEXT.boku.o, p: `${t('boneP')} ${t('omen', { n: 4 - Math.floor(d) % 4, a: w(rough(d)), b: w(rough(d + 4)) })}`, a: [[t('go'), done]] }); },
};

// ---- 旗を立てて終わる
function askFlag() { if (S.boat && GRID[cellAt(S)] < 2) return toast(t('flagSea')); show({ h: t('flagQ'), p: t('flagP'), a: [[t('flagYes'), () => plantFlag(false)], [t('flagNo'), done]], esc: () => dlg.close() }); }
function plantFlag(timeup) {
  if (S.over) return; if (Fight.on()) Fight.stop(); if (fight) { fight = null; if (V) V.foe = null; } if (dlg.open) dlg.close(); gale = false; if (V) V.storm = false;
  S.over = true; moving = plan = pending = null; fast = false; S.flag = { x: S.x, y: S.y }; ['kyu', 'himiko', 'kagami', 'sonogo'].forEach(learn); S.res = judge(); const f = S.flag;
  flags.push({ lon: +(T.lon0 + f.x / MAPW * (T.lon1 - T.lon0)).toFixed(2), lat: +(T.lat1 - f.y / MAPH * (T.lat1 - T.lat0)).toFixed(2), a: S.res.a, s: +S.sea.toFixed(1), l: +S.land.toFixed(1), t: new Date().toISOString().slice(0, 10) }); flags = flags.slice(-200); try { localStorage.setItem(KF, JSON.stringify(flags)); } catch {}
  save(); setFlags(); view.yaw = 0; look(S, 40); snd.play('flag'); ui();
  show({ s: scene('village', PROP.tower(70, 160, 1.05) + PROP.tower(335, 160, 1.05) + PROP.store(200, 140, .9) + at('spear', 150, 186, 1) + at('spear', 250, 186, 1)), h: t(timeup ? 'timeT' : 'gateT'), o: TEXT.kyu.o, p: t(timeup ? 'timeP' : 'gateP'), a: [[t('gateA'), queen]] });
}
function queen() {
  show({ s: Gala.wrap(scene('hall', at('queen', 200, 150, 1.05) + '<path d="M96 10h208v132H96z" fill="#d9c48f" opacity=".42"/>' + Array.from({ length: 20 }, (_, i) => `<path d="M96 ${14 + i * 6.6}h208" stroke="#8b6b34" opacity=".6"/>`).join('') + at('woman', 66, 184, .9) + at('woman', 336, 184, .9)), 'hall'), h: t('queenT'), o: TEXT.himiko.o, p: t('queenP'), a: [[t('queenA'), () => show({ s: Gala.wrap(scene('hall', at('wei', 130, 182, 1.15, { box: 1, beard: 1 }) + at('chief', 260, 180, 1.15) + '<g transform="translate(196 60)"><path d="M-16 0h32v18h-32z" fill="#e3b93f"/><path d="M-9 0q9-16 18 0z" fill="#c9982a"/></g>'), 'hall'), h: t('wangT'), o: TEXT.keisho.o, p: L.text.keisho[1], a: [[t('wangA'), report]] })]] });
}
function judge() {
  const p = S.flag, F = SITES.fumi, pa = findPath(F, p, 'sea'), km = pa ? pa.km : kmBetween(F, p), li = km / 1.3, br = bearing(F, p), avg = 101, rt = [li / avg, li / 434], sd = angDiff(br, 180);
  const at_ = (x, y) => { const q = { x: p.x + x / PX, y: p.y + y / PX }; return q.x < 0 || q.y < 0 || q.x >= MAPW || q.y >= MAPH ? 0 : GRID[cellAt(q)] ? 1 : 0; };
  let run = 0, k5 = 0; for (let x = 3; x < 330 && !k5; x += 3) { let l = 0; for (let y = -24; y <= 24; y += 3) l += at_(x, y); if (l < 5) run += 3; else if (run >= 12) k5 = run <= 160 ? 2 : 1; else run = 0; }
  let land = 0, n = 0; for (let y = 40; y <= 160; y += 6) for (let x = -45; x <= 45; x += 6) { n++; land += at_(x, y); }
  const K = SITES.kunu, kd = kmBetween(p, K), ka = angDiff(bearing(p, K), 180), k6 = kd > 6 && kd < 200 && ka <= 50 ? 2 : (kd > 6 && kd < 250 && ka <= 75) || land / n > .25 ? 1 : 0;   // 狗奴国は菊池市。遠い地では南に陸があれば△
  const w = (v, a, b, c, d) => v >= a && v <= b ? 2 : v >= c && v <= d ? 1 : 0;
  const k = [Math.max(w(rt[0], .65, 1.35, .45, 1.8), w(rt[1], .7, 1.3, .5, 1.5)), sd <= 27 ? 2 : sd <= 62 ? 1 : 0, w(S.sea, 8, 12, 5, 15), w(S.land, 24, 30.6, 14, 40), k5, k6];
  const near = Object.keys(SITES).sort((a, b) => kmBetween(p, SITES[a]) - kmBetween(p, SITES[b]))[0], th = THEORIES.map(id => [id, kmBetween(p, SITES[id])]).sort((a, b) => a[1] - b[1])[0];
  return { km, li, br, k, a: k.reduce((x, v) => x + v, 0) / 2, near, nd: kmBetween(p, SITES[near]), nb: bearing(SITES[near], p), th: th[1] < 26 ? th[0] : '', stop: !phase2() };
}
const place = r => r.nd < 7 ? t('resAt', { p: now(r.near) }) : t('resNear', { p: now(r.near), d: d8(r.nb), n: Math.round(r.nd) });
let store = () => '';   // アプリの案内は Web 版だけ。次の行はアプリに同梱するとき取り除かれる
store = () => Ads.app ? '' : `<a class="btn" target="_blank" rel="noopener" href="https://play.google.com/store/apps/details?id=jp.techgym.yamataikoku">${t('store')}</a>`;   // @web-only
function report() {
  const r = S.res, f = flags[flags.length - 1], url = `${URL0}?f=${f.lon},${f.lat}`, all = Object.keys(TEXT).length;
  const txt = t('shareText', { p: place(r), s: Math.round(S.sea), l: Math.round(S.land), a: r.a, b: 6 }) + (S.redo ? ` ${t('redoN', { n: S.redo })}` : '') + '\n#techgym', K = [[t('k1'), t('k1r', { n: num(r.km), m: Math.round(r.li) })], [t('k2'), t('k2r', { d: d8(r.br) })], [t('k3'), t('k34r', { n: S.sea.toFixed(1) })], [t('k4'), t('k34r', { n: S.land.toFixed(1) })], [t('k5'), ''], [t('k6'), '']];
  show({ k: 'res', h: t('resMine'), p: `<div class="sum big"><b>${place(r)}</b><br><span class="small">${f.lat}°N ${f.lon}°E</span></div>${r.stop ? `<p>${t('resStop')}</p>` : ''}
    <div class="acts share"><button class="main" id="sh">${t('share')}</button><a class="btn" target="_blank" rel="noopener" href="https://x.com/intent/post?text=${encodeURIComponent(txt)}&url=${encodeURIComponent(url)}">${t('shareX')}</a><button id="cp">${t('copy')}</button></div>
    <h3>${t('resFit', { a: r.a, b: 6 })}</h3><ul class="fit">${K.map(([a, b], i) => `<li><i class="k${r.k[i]}">${t(['no', 'near', 'yes'][r.k[i]])}</i><span><b>${a}</b>${b ? `<br><span class="small">${b}</span>` : ''}</span></li>`).join('')}</ul>
    <h3>${t('resTheory')}</h3><p>${r.th ? `<b>${L.theory[r.th][0]}</b><br>${L.theory[r.th][1]}` : t('resNoTheory')}</p>
    <p class="small" style="margin-top:12px">${t('resDist')} ${num(S.km)}km　${t('resNotes')} ${Object.keys(S.lore).length}/${all}${S.redo ? `　${t('redoN', { n: S.redo })}` : ''}</p>
    <div class="acts"><button id="zk">${t('zukT')}<small>${t('zukN', zukN())}</small></button>${store()}</div><h3>${t('after')}</h3>${slips(TEXT.sonogo.o)}<p>${L.text.sonogo[1]}</p><p class="small" style="margin-top:12px">${t('resOpen')}</p>`, a: [[t('viewMap'), done], [t('playAgain'), () => ad(() => begin(fresh()))], [t('toTitle'), () => ad(toTitle)]] });
  dlg.querySelector('[data-i="0"]').classList.remove('main');
  const copy = async () => { try { await navigator.clipboard.writeText(txt + '\n' + url); toast(t('copied')); $('cp').textContent = t('copied'); } catch { prompt(t('copy'), txt + '\n' + url); } };
  $('sh').onclick = async () => { const P = Ads.plug('Share'); if (P) { try { await P.share({ text: txt, url }); } catch {} } else if (navigator.share) { try { await navigator.share({ text: txt, url }); } catch (e) { if (e.name !== 'AbortError') copy(); } } else copy(); }; $('cp').onclick = copy; $('zk').onclick = () => { snd.play('tap'); dlg.close(); zukan(); dlg.querySelector('.acts [data-i]').onclick = () => { dlg.close(); report(); }; };
}

// ---- 画面
let tt; const TO = $('toast'), toast = s => { const e = TO; (dlg.open ? dlg : $('stage')).append(e);   // 対話の書きかえで外れても失わないよう、枠を握っておく
  e.innerHTML = s; e.classList.add('on'); clearTimeout(tt); tt = setTimeout(() => e.classList.remove('on'), 2800); };
let hk = ''; function hud() {
  const lf = Math.max(0, TOTAL - total()) * 60, c = `${lf / 60 | 0}:${String(Math.floor(lf % 60)).padStart(2, '0')}`; $('clock').textContent = c; skyHud();
  const k = [S.sea.toFixed(1), S.land.toFixed(1), S.food | 0, Math.round(S.vigor), S.silk, Math.round(S.trust), code].join(); if (k === hk) return; hk = k;
  for (const [id, v, m] of [['msea', S.sea, SEA], ['mland', S.land, LAND]]) { const e = $(id); e.querySelector('b').textContent = t('of', { a: v.toFixed(1), b: m }); e.querySelector('u').style.width = Math.min(100, v / m * 100) + '%'; e.classList.toggle('over', v > m); }
  $('stats').innerHTML = [['food', S.food | 0, S.food < 6], ['vigor', Math.round(S.vigor), S.vigor < 30], ['silk', S.silk, S.silk < 2], ['trust', Math.round(S.trust), S.trust < 20]].map(([a, v, l]) => `<div class="${l ? 'low' : ''}"><dt>${t(a)}</dt><dd>${v}</dd></div>`).join('');
}
const VIEW = {
  Trip() {
    if (S.over) return `<h2>${t('resT')}</h2><div class="acts"><button class="main" data-f="report">${t('resT')}</button><button data-f="again">${t('playAgain')}</button></div>`;
    if (plan) { const n = plan.site ? (S.been[plan.site] || CPS.includes(plan.site) ? name(plan.site) : t('unknown')) : t(GRID[cellAt(plan.to)] < 2 ? 'water' : 'wild'), b = (k, l) => { const p = plan[k]; return p ? `<button data-go="${k}"${plan.path === p ? ' class="main"' : ''}>${l}<small>${t('about', { n: p.days < 9.95 ? p.days.toFixed(1) : Math.round(p.days), k: num(p.km) })}</small></button>` : ''; };
      return `<h2>${t('toPlace', { p: n })}</h2>${plan.path ? `<div class="acts">${b('sea', t(plan.sea && plan.sea.days - plan.sea.sea > .9 ? 'bySeaLand' : 'bySea'))}${b('land', t('byLand'))}<button data-f="nop">${t('cancel')}</button></div>` : `<p>${t('noway')}</p>`}${plan.path && plan.path.days > S.food ? `<p class="eff">${t('lowfood')}</p>` : ''}`; }
    const next = CPS[S.cp], id = S.at, flagB = phase2() ? `<div class="acts"><button class="flag" data-f="flag">${t('flag')}<small>${t('flagS')}</small></button></div>` : '';
    if (moving) return `<h2>${t(S.boat ? 'sea' : 'land')}</h2><p>${moving.site && (S.been[moving.site] || CPS.includes(moving.site)) ? t('moving', { p: name(moving.site) }) : t('movingUnknown')}</p><div class="acts"><button data-f="stop">${t('stop')}</button></div>${flagB}`;
    let h = next ? `<div class="sum">${t('next')}<br><b>${name(next)}</b><br><span class="small">${now(next)}</span></div>${id === next ? '' : `<div class="acts"><button class="main" data-f="next">${t('showRoute')}</button></div>`}` : `<div class="sum">${t('goalFind')}<br><b>${t('goalQueen')}</b><br><span class="small">${t('goalHint')}</span></div><div class="acts"><button class="main" data-f="dir">${t('dirT')}</button></div>${flagB}`;
    if (id) { const wa = !'gh'.includes(SITES[id].k), news = wa && S.sv[id] && S.trust >= HEAR && told().length < 5 && !told().includes(id);
      h += `<h2>${name(id)}</h2><div class="acts">${wa ? `<button data-a="survey"${S.sv[id] && !news ? '' : ' class="hi"'}>${t('aSurvey')}<small>${t(news ? 'hintT' : S.sv[id] ? 'aSurveyed' : 'aSurveyS')}</small></button><button data-a="walk">${t('aWalk')}</button>` : ''}<button data-a="buy"${canBuy() ? '' : ' disabled'}>${t('aBuy')}<small>${t('aBuyS', { n: rice() })}</small></button><button data-a="rest">${t('aRest')}<small>${t('aRestS')}</small></button>${wa ? `<button data-a="bone">${t('aBone')}</button>` : ''}</div>`;
    } else h += `<h2>${t(S.boat ? 'onboat' : 'camp')}</h2><div class="acts"><button data-a="camp">${t('aCamp')}<small>${t('aCampS')}</small></button></div>`;
    return h + `<p class="small">${t('tapmap')}</p>`;
  },
  Route() {
    let k = 0, l = 0; const rows = LEGS.map((g, i) => { const d = i < S.cp, m = d && measureLeg(g); if (d) { k += m.km; l += g.li; } return `<li class="${d ? 'done' : i === S.cp ? 'next' : ''}"><span class="mk"></span><span><b>${name(g.to)}</b><br><span class="small">${t(g.yo ? 'li' : 'liX', { n: num(g.li) })} ${g.d ? L.dir[g.d] : ''} ${t(g.way)}</span></span><span class="r">${d ? `${t('km', { n: Math.round(m.km) })}<br>${d8(m.br)}` : ''}</span></li>`; }).join(''), id = phase2() ? 'yama' : CPS[S.cp];
    return `<h2>${t('routeT')}</h2>${slips(TEXT[id].o)}<p>${L.text[id][1]}</p><ul class="cp">${rows}<li class="${phase2() ? 'next' : ''}"><span class="mk"></span><span><b>${t('goalQueen')}</b><br><span class="small">${t('remain')}</span></span><span class="r"></span></li></ul><div class="sum">${t('routeSum', { a: num(l) })}${l ? `<br><b>${t('routeAvg', { n: Math.round(k / l * 1000) })}</b>` : ''}</div><p class="small">${t('shortNote')}</p><p class="small">${t('routeNote')}</p>`;
  },
  Read() {
    if (!phase2()) return `<h2>${t('readT')}</h2><p>${t('readLock')}</p>`; const r = S.read, o = (g, v, s) => `<label><input type="radio" name="${g}" value="${v}" id="${g}-${v}"${r[g] === v ? ' checked' : ''}><span>${s}</span></label>`, sv = Object.keys(S.sv).filter(id => id === 'kunu' || L.survey[id]);
    return `<h2>${t('readT')}</h2><p>${t('readP')}</p><fieldset><legend>${t('rDist')}</legend>${o('dist', 'li', t('rLi'))}${o('dist', 'wei', t('rWei'))}${o('dist', 'day', t('rDay'))}</fieldset><fieldset><legend>${t('rDir')}</legend>${o('dir', 'any', t('rAny'))}${o('dir', 'S', t('rS'))}${o('dir', 'E', t('rE'))}</fieldset><label><input type="checkbox" id="ron"${r.on ? ' checked' : ''}><span>${t('rShow')}</span></label><h3>${t('evid')}</h3>${sv.length ? `<ul class="log">${sv.map(id => `<li><b>${name(id)}</b><br>${survey(id)}</li>`).join('')}</ul>` : `<p>${t('evidNone')}</p>`}${told().length ? `<h3>${t('hintT')}</h3><ul class="log">${told().map((id, i) => `<li><b>${name(id)}</b><br>${t('h' + (i + 1))}</li>`).join('')}</ul>` : ''}`;
  },
  Notes() { const A = Object.keys(TEXT); return `<h2>${t('notesT')} ${A.filter(k => S.lore[k]).length}/${A.length}</h2>` + ['Route', 'Custom', 'State', 'Envoy'].map(c => { const g = A.filter(k => TEXT[k].c === c), u = g.filter(k => !S.lore[k]).length; return `<h3>${t('c' + c)}</h3>` + g.filter(k => S.lore[k]).map(k => `<details><summary>${L.text[k][0]}</summary><div>${slips(TEXT[k].o)}<p>${L.text[k][1]}</p></div></details>`).join('') + (u ? `<p class="small">${t('notesLeft', { n: u })}</p>` : ''); }).join(''); },
  Crew() { return `<h2>${t('crewT')}</h2><div class="crew">${CREW.map(k => `<div class="${sick(k) ? 'ill' : ''}"><b>${L.crew[k][0]}</b><br>${sick(k) ? t('ill') : L.crew[k][1]}</div>`).join('')}${S.been.kuya ? `<div><b>${t('jisaiT')}</b><br>${t(S.jisai ? 'jisaiP' : 'jisaiGone')}</div>` : ''}</div><h3>${t('goodsT')}</h3><p>${t('goodsP')}</p><div class="acts"><button data-f="zukan">${t('zukT')}<small>${t('zukN', zukN())}</small></button><button data-f="how">${t('howto')}</button><button data-f="quit">${t('quit')}</button></div>`; },
};
const F = { dir: whither, zukan: () => zukan(), next: () => setPlan(CPS[S.cp]), nop: () => { plan = null; ui(); }, stop: () => { moving = null; ui(); }, flag: askFlag, report, again: () => ad(() => begin(fresh())), how: () => howto(), quit: () => show({ h: t('quitQ'), p: t('quitP'), a: [[t('go'), done], [t('quitY'), () => ad(() => begin(fresh()))]], esc: () => dlg.close() }) };
function ui() {
  if (!S || idle) return; hk = sk = ''; hud(); need = true; ambience();
  $('tabs').innerHTML = Object.keys(VIEW).map(k => `<button data-t="${k}" aria-selected="${k === tab}">${t('tab' + k)}</button>`).join('');
  const b = $('body'), same = b.dataset.t === tab, y = b.scrollTop; b.innerHTML = VIEW[tab](); b.dataset.t = tab; b.scrollTop = same && tab !== 'Trip' ? y : 0;
  $('pause').textContent = t(paused ? 'resume' : 'pause'); $('fast').textContent = t(fast ? 'normal' : 'fast'); $('mute').textContent = t(snd.muted ? 'unmute' : 'mute'); $('lleft').textContent = t('left'); $('here').textContent = t('here'); $('zin').ariaLabel = t('zin'); $('zout').ariaLabel = t('zout'); cv.ariaLabel = t('mapAria'); $('msea').querySelector('span').textContent = t('sea'); $('mland').querySelector('span').textContent = t('land'); $('veil').hidden = !paused; $('veil').innerHTML = `<div><span>${t('paused')}</span><button class="main" id="vr">${t('resume')}</button><button id="vt">${t('toTitle')}</button></div>`; $('vr').onclick = unpause; $('vt').onclick = () => ad(toTitle); $('pause').hidden = $('fast').hidden = !!S.over;
}
$('panel').addEventListener('click', e => { const b = e.target.closest('button'); if (!b || b.disabled) return; const d = b.dataset; if (d.t) { snd.play('tap'); tab = d.t; ui(); } else if (d.f) F[d.f](); else if (d.a && !moving) ACT[d.a](); else if (d.go) go(plan[d.go]); });
$('panel').addEventListener('change', e => { const o = e.target; if (o.name) S.read[o.name] = o.value; else if (o.id === 'ron') S.read.on = o.checked; save(); ui(); $(o.id)?.focus(); });
const unpause = () => ad(() => { if (paused) { paused = false; ui(); } }); $('pause').onclick = () => { if (paused) return unpause(); paused = true; ui(); }; $('fast').onclick = () => { fast = !fast; ui(); }; $('mute').onclick = () => { snd.setMute(!snd.muted); ui(); };
for (const k of ['keydown', 'keyup']) addEventListener(k, e => Fight.key(e, k === 'keydown'));
document.addEventListener('visibilitychange', () => { if (Ads.isShowing()) return; if (document.hidden && Fight.on()) Fight.pause(true); if (Ads.app && document.hidden && S && !idle && !S.over && S.run && !paused) { paused = true; ui(); } snd.suspend(document.hidden); save(); });
// Android の戻るボタン。旅の間は一時停止、題と結果の画面ではアプリを終える
Ads.plug('App')?.addListener('backButton', () => {
  if (Ads.isShowing()) return; if (Fight.on()) return Fight.state().paused || Fight.pause(true); if (dlg.open && dlg.dataset.k !== 'res') return onEsc?.(); if (!S || idle || S.over) return Ads.plug('App').exitApp(); if (!paused) { paused = true; ui(); }
});
// 旗の図鑑。旗をいちばん近い土地にまとめ、まだの地は「？」で並べる
const LANDS = Object.keys(SITES);
const zuk = () => { const m = {}; flags.forEach((f, i) => { const p = xy(f.lon, f.lat), n = LANDS.slice().sort((a, b) => kmBetween(p, SITES[a]) - kmBetween(p, SITES[b]))[0]; (m[n] = m[n] || []).push({ ...f, i: i + 1, p, km: kmBetween(p, SITES[n]), br: bearing(SITES[n], p) }); }); return m; };
const zukN = () => ({ n: Object.keys(zuk()).length, m: LANDS.length });
function zukan() {
  const m = zuk(), fp = flags.map(f => xy(f.lon, f.lat)), X0 = Math.max(0, Math.min(1080, ...fp.map(p => p.x - 60))), Y0 = Math.max(0, Math.min(700, ...fp.map(p => p.y - 60))), XW = MAPW - X0, YH = MAPH - Y0, ids = Object.keys(m).sort((a, b) => Math.max(...m[b].map(f => f.a)) - Math.max(...m[a].map(f => f.a)) || m[b].length - m[a].length), pos = p => `left:${clamp((p.x - X0) / XW * 100, 1, 99)}%;top:${clamp((p.y - Y0) / YH * 100, 3, 99)}%`;
  const card = id => { const l = m[id], b = l.reduce((x, f) => f.a > x.a ? f : x), th = L.theory[id]; return `<details class="zk"><summary><span><b>${name(id)}</b><small>${b.km < 7 ? now(id) : t('resNear', { p: now(id), d: d8(b.br), n: Math.round(b.km) })}</small></span><i>${t('resFit', { a: b.a, b: 6 })}<small>${t('zukC', { n: l.length })}</small></i></summary><div>${th ? `<p><b>${th[0]}</b><br>${th[1]}</p>` : ''}<p>${survey(id)}</p><ul class="log">${l.slice().reverse().map(f => `<li>${f.t ? `${f.t}　` : ''}${f.lat}°N ${f.lon}°E　${f.a}/6${f.s != null ? `<br><span class="small">${t('sea')} ${t('days', { n: f.s })}　${t('land')} ${t('days', { n: f.l })}</span>` : ''}</li>`).join('')}</ul></div></details>`; };
  show({ h: t('zukT'), p: `<div class="zmap" style="aspect-ratio:${XW}/${YH};background-size:${MAPW / XW * 100}% ${MAPH / YH * 100}%;background-position:100% 100%">${LANDS.filter(id => !m[id] && SITES[id].x > X0 + 10 && SITES[id].y > Y0 + 10).map(id => `<i style="${pos(SITES[id])}"></i>`).join('')}${flags.map(f => `<u style="${pos(xy(f.lon, f.lat))}"></u>`).join('')}</div><p class="eff">${t('zukN', zukN())}</p>${ids.length ? ids.map(card).join('') : `<p>${t('flagsNone')}</p>`}<ul class="zq">${LANDS.filter(id => !m[id]).map(() => '<li>？</li>').join('')}</ul>`, a: [[t('close'), () => {}]], esc: () => dlg.close() });
}
function howto() { const top = idle, shut = () => { if (top) ad(() => {}); }, o = L.how.slice(); o.splice(2, 0, PC ? L.howPc : L.howTouch); show({ k: 'how', h: t('howto'), p: o.map(([a, b]) => `<h3>${a}</h3><p>${b}</p>`).join('') + (Ads.app ? `<div class="acts foot">${Ads.needPrivacy() ? `<button id="adset">${t('adset')}</button>` : ''}<a class="btn" target="_blank" rel="noopener" href="https://techgym.jp/privacy-policy${code === 'ja' ? '' : '-en'}/">${t('privacy')}</a></div><p class="small">${window.APP_VERSION}</p>` : ''), a: [[t('close'), shut]], esc: () => { dlg.close(); shut(); } }); if ($('adset')) $('adset').onclick = Ads.privacyForm; }
function setFlags() { if (V) V.setFlags([...(S?.flag ? [S.flag] : []), ...(friend ? [friend] : []), ...flags.map(f => xy(f.lon, f.lat))].map(p => ({ x: p.x * PX, z: p.y * PX }))); }

function begin(s) {
  if (Fight.on()) Fight.stop(); S = s; idle = false; moving = plan = pending = fight = null; paused = fast = false; tab = 'Trip'; if (dlg.open) dlg.close(); if (V) { V.foe = null; V.storm = false; } { gale = spoils = false; }
  $('title').hidden = true; seaS = -1; for (const i of ['hud', 'tools', 'panel', 'sky']) $(i).hidden = false; resetFog(); sight(); sites(); setFlags(); view.yaw = 0; look(S, 42, true); resize(); save(); ui();
  if (S.over) report();
  else if (!S.run) show({ s: scene('shore', PROP.boat(100, 142, .9) + at('wei', 190, 184, 1.05, { box: 1, beard: 1 }) + at('wei', 240, 184, .95, { scroll: 1, robe: '#3a4f7a' }) + at('wei', 288, 184, .95, { robe: '#3e6a52' }) + at('guard', 336, 184, .98)), h: t('openT'), o: TEXT.shishi.o, p: `${t('openP')}<p>${t('openP2')}</p>`, a: [[t('depart'), () => { S.run = 1; done(); }]] });
}
function toTitle() { // 旅は残したまま、題の画面へ
  save(); if (Fight.on()) Fight.stop(); if (dlg.open) dlg.close(); for (const x of snd.playing()) snd.loop(x, false); S = moving = plan = pending = fight = aim = null; idle = true; paused = fast = false; if (V) { V.foe = null; V.storm = false; } { gale = spoils = false; }
  for (const i of ['hud', 'tools', 'panel', 'sky', 'veil']) $(i).hidden = true; $('title').hidden = false; Object.assign(view, VIEW0); resetFog(false); sites(); setFlags(); if (friend) look(friend, 160, true); resize(); title();
}
function title() {
  const v = /^(ja|zh-Hant)$/.test(code); $('name').textContent = t('title'); $('title').className = v ? 'tate' : 'yoko'; $('how').textContent = t('howto'); const old = load(), ok = old?.track && old.run && !old.over; $('cont').hidden = !ok; $('cont').textContent = t('cont'); $('new').textContent = t(ok ? 'restart' : 'start'); $('new').className = ok ? '' : 'main'; $('langl').textContent = t('lang');
  document.addEventListener('click', () => snd.wake(), { once: true });   // 触れるまでは鳴らせないので、題の曲は最初の一触れから
  $('cont').onclick = () => { snd.wake(); snd.play('tap'); ad(() => begin(old)); }; $('new').onclick = () => { snd.wake(); snd.play('tap'); ad(() => begin(fresh())); }; $('how').onclick = () => { snd.wake(); howto(); }; $('zuk').textContent = t('zukT'); $('zuk').hidden = !flags.length; $('zuk').onclick = () => { snd.wake(); zukan(); }; need = true;
}
async function boot() {
  await setLang(detect()).catch(() => setLang('ja')); $('name').textContent = t('title'); $('title').className = /^(ja|zh-Hant)$/.test(code) ? 'tate' : 'yoko';
  $('lang').innerHTML = Object.entries(LANGS).map(([k, n]) => `<option value="${k}"${k === code ? ' selected' : ''} lang="${k}">${n}</option>`).join(''); $('lang').onchange = async e => { await setLang(e.target.value, true); title(); };
  const size = LITE ? 705e3 : 2080e3, audio = snd.NAMES.length; let got = 0, a = 0; const show_ = () => { const p = Math.min(1, got / size * .75 + a / audio * .25); $('ld').style.width = p * 100 + '%'; $('ldt').textContent = `${t('loading')} ${Math.round(p * 100)}%`; }; show_();
  const terr = (async () => { const r = await fetch(`assets/terrain-${LITE ? 's' : 'l'}.png`); if (!r.ok) throw Error('terrain'); const rd = r.body.getReader(), ch = []; for (;;) { const { done: d, value } = await rd.read(); if (d) break; ch.push(value); got += value.length; show_(); } return new Blob(ch, { type: 'image/png' }); })();
  try {
    const [blob] = await Promise.all([terr, snd.loadAudio(() => { a++; show_(); }), document.fonts ? Promise.race([document.fonts.ready, new Promise(r => setTimeout(r, 3000))]) : 0]);
    try { const { View3D } = await import('./view3d.js'), v = new View3D($('gl'), fog, LITE); await v.load(blob); V = v; } catch (e) { console.warn('3D', e); V = null; $('gl').hidden = true; flat.onload = () => need = true; flat.src = 'assets/terrain.jpg'; }
  } catch (e) { console.error(e); $('ldt').textContent = t('loadfail'); return; }
  $('gl').addEventListener('webglcontextlost', () => location.reload());
  resetFog(false); sites(); setFlags(); if (friend) look(friend, 160, true); resize(); $('load').hidden = true; $('menu').hidden = false; Ads.init(snd.suspend); title(); requestAnimationFrame(frame);
  { const l = SCENES(), nx = () => { const u = l.shift(); if (u) { const i = new Image(); i.onload = i.onerror = nx; i.src = u; } }; nx(); nx(); }   // 情景の絵を先に取り寄せておく
  if (location.hash === '#test') window.G = { Ads, toTitle, snd, EVENTS, JISAI_END, CPSC, ui, sites, get S() { return S; }, get V() { return V; }, get moving() { return moving; }, view, look, setPlan, go, get plan() { return plan; }, advance, ambush, Fight, storm, begin, fresh, visit, plantFlag, get dlg() { return dlg; } };   // @web-only
}
boot();
