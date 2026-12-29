// 賊との立ち回り。隊長(左)を動かして、右から来る賊と戦う。絵は assets/scene の一枚絵をつないで動かす
const $ = i => document.getElementById(i), clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const IM = {}, img = k => IM[k] || (IM[k] = Object.assign(new Image(), { src: `assets/scene/${k}.webp` }));
export const KEYS = ['p_idle', 'p_w1', 'p_w2', 'p_hit', 'p_def', 'p_hurt', 'b_w1', 'b_w2', 'b_up', 'b_hit', 'b_hurt', 'archer'];
const U = 62, REACH = 2.15, CUT = 1.35;                                       // 一メートルの大きさ、矛の届く間合い、刀の届く間合い
let F = null, sd = 1; const rnd = () => { sd = sd + 0x6D2B79F5 | 0; let t = Math.imul(sd ^ sd >>> 15, 1 | sd); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };   // 賊の動きは種から決める(戦い直しで同じ賊が来る)
 export const on = () => !!F;
export const state = () => F;
const PLAN = boat => boat ? [['b'], ['b', 'a'], ['b', 'b'], ['b', 'a', 'b']] : [['b'], ['b', 'b'], ['a', 'b'], ['b', 'b', 'a']];   // 寄せ手の組。最後に頭目

const fitKeys = () => { for (const id of ['fv', 'fg', 'fa']) { const b = $(id); if (!b) return; b.style.fontSize = ''; b.style.overflowWrap = 'normal'; const c = document.createElement('canvas').getContext('2d'), f = getComputedStyle(b), px = parseFloat(f.fontSize), w = b.clientWidth - 8; if (!w) return; c.font = `${f.fontWeight} ${px}px ${f.fontFamily}`; const m = Math.max(...b.textContent.split(/\s+/).map(x => c.measureText(x).width)); if (m > w && /^[\p{Script=Latin}\p{Script=Cyrillic}\s'’-]+$/u.test(b.textContent)) b.style.fontSize = Math.max(10, Math.floor(px * w / m * 2) / 2) + 'px'; else if (m > w) b.style.overflowWrap = 'anywhere'; } };
export function start(o) { // o: {seed, resume(再開の前に通す所), boat, weak, bg, t, snd, end(勝ったか, 残りの力, 受けた傷)}
  sd = o.seed | 0; KEYS.forEach(img); const bg = img(o.bg), hp = o.weak ? 4 : 5;
  F = { ...o, bg, t: 0, x: 2.2, hp, max: hp, st: 'idle', s: 0, face: 0, foes: [], arrows: [], fx: [], wave: -1, plan: PLAN(o.boat), vol: 0, volMax: o.weak ? 12 : 8, shield: 1, dir: 0, guard: false, shake: 0, stop: 0, hurt: 0, over: 0, walk: 0, paused: false, tip: 9, t_: o.t('fGood'), calm: matchMedia('(prefers-reduced-motion:reduce)').matches };
  const e = $('fight'), L = o.t; e.hidden = false; e.innerHTML = `<canvas id="fcv"></canvas><div class="fhud"><div class="fbar"><span>${L('vigor')}</span><i><u id="fhp"></u></i></div><div class="fbar foes"><span>${L('fFoe')}</span><i><u id="ffo"></u></i></div><button id="fps" aria-label="${L('pause')}">Ⅱ</button></div><p id="ftip">${L('fTip')}</p><div class="fkeys"><div><button id="fl" aria-label="←">◀</button><button id="fr" aria-label="→">▶</button></div><div><button id="fv">${L('fVol')}<u></u></button><button id="fg">${L('fGrd')}</button><button id="fa">${L('fAtk')}</button></div></div>`;
  const hold = (id, dn, up) => { const b = $(id), end = ev => { ev.preventDefault(); b.classList.remove('on'); up?.(); }; b.addEventListener('pointerdown', ev => { ev.preventDefault(); try { b.setPointerCapture(ev.pointerId); } catch {} b.classList.add('on'); dn(); }); for (const k of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(k, end); };
  hold('fl', () => F.dir = -1, () => { if (F?.dir === -1) F.dir = 0; }); hold('fr', () => F.dir = 1, () => { if (F?.dir === 1) F.dir = 0; });
  fitKeys(); document.fonts?.ready.then(fitKeys); hold('fa', thrust); hold('fg', () => guard(true), () => guard(false)); hold('fv', volley); $('fps').onclick = ask; e.oncontextmenu = ev => ev.preventDefault(); next(); size();
}
export function ask() { if (F?.paused && F.resume) F.resume(() => pause(false)); else pause(); }
export function pause(v) { if (!F) return; F.paused = typeof v === 'boolean' ? v : !F.paused; F.dir = 0; guard(false); $('fps').textContent = F.paused ? '▶' : 'Ⅱ'; $('fight').classList.toggle('stop', F.paused); }
export function stop() { F = null; const e = $('fight'); e.hidden = true; e.innerHTML = ''; }
const total = () => F.plan.flat().length + 3, left = () => F.plan.slice(F.wave + 1).flat().length + (F.boss ? 0 : 3) + F.foes.reduce((s, f) => s + (f.boss ? f.hp / 2 : f.hp > 0 ? 1 : 0), 0);
function next() {
  F.wave++; const g = F.plan[F.wave]; let k = 0; if (g) for (const q of g) F.foes.push({ k: q, x: 9.6 + k++ * 1.1, hp: q === 'a' ? 1 : 2, st: 'come', s: 0, w: rnd(), wait: .5 + rnd() * .7 });
  else if (!F.boss) { F.boss = true; F.foes.push({ k: 'b', boss: 1, x: 10, hp: 6, st: 'come', s: 0, w: 0, wait: .6 }); }
}
function thrust() { if (!F || F.paused || F.over || F.st === 'hit' || F.hurt > .25) return; F.st = 'hit'; F.s = 0; F.done = false; F.guard = false; F.snd.play('swing'); }
function guard(v) { if (!F || F.over) return; if (v && !F.guard) F.gt = F.t; F.guard = v; if (v && F.st === 'hit' && F.s > .2) F.st = 'idle'; }
function volley() { if (!F || F.paused || F.over || F.vol > 0) return; F.vol = F.volMax; F.rain = .55; F.snd.play('bow'); for (let i = 0; i < 16; i++) F.arrows.push({ ally: 1, x: .2 - Math.random() * 1.5, y: 1.6 + Math.random() * .6, t: -Math.random() * .22, to: 3.6 + Math.random() * 6.6 }); }
function strike(f, n) {
  const crit = f.st === 'open'; f.hp -= crit ? n * 2 : n; F.snd.play('hit'); F.stop = crit ? .10 : .05; F.shake = crit ? .3 : .15; spark(f.x - .1, 1.15, crit ? '#ffe9ad' : '#ffd9a0', crit ? 14 : 8);
  if (f.hp <= 0) { f.st = 'dead'; f.s = 0; } else if (!f.boss || crit || f.st !== 'up') { f.st = 'hurt'; f.s = 0; } f.x += f.boss ? .25 : .45;
}
function wound(from) { if (F.hurt > 0 || F.over) return; F.hp--; F.hurt = .9; F.st = 'hurtp'; F.s = 0; F.x = clamp(F.x - .45, .7, 8); F.shake = .4; F.snd.play('hurt'); spark(F.x + .2, 1.2, '#e2553d', 9); if (F.hp <= 0) { F.over = 1.5; F.won = false; F.guard = false; } }
function parry(f, heavy) { // 楯で受ける。直前に構えると相手がよろめく
  const just = F.t - F.gt < .22; F.snd.play('block'); spark(F.x + .55, 1.2, '#fff1bd', just ? 16 : 6); F.shake = .12; F.x = clamp(F.x - (heavy ? .5 : .18), .7, 8);
  if (just) { F.word = .8; F.stop = .1; if (f) { f.st = 'open'; f.s = 0; } } else { F.shield -= heavy ? .55 : .22; if (F.shield <= 0) { F.shield = .35; F.guard = false; F.hurt = 0; wound(); } }
}
function spark(x, y, c, n) { for (let i = 0; i < n; i++) F.fx.push({ x, y, vx: (Math.random() - .5) * 6, vy: Math.random() * 4, c, t: .35 + Math.random() * .25 }); }
export function key(e, down) {
  if (!F) return false; const k = e.key.toLowerCase(), m = { arrowleft: 'l', a: 'l', arrowright: 'r', d: 'r', z: 'a', j: 'a', ' ': 'a', enter: 'a', x: 'g', k: 'g', arrowdown: 'g', s: 'g', c: 'v', l: 'v', arrowup: 'v', p: 'p', escape: 'p' }[k]; if (!m) return false; if (e.target?.id === 'fps' && (k === ' ' || k === 'enter')) return false; e.preventDefault(); if (e.repeat) return true;
  if (m === 'l' || m === 'r') { const d = m === 'l' ? -1 : 1; if (down) F.dir = d; else if (F.dir === d) F.dir = 0; } else if (m === 'g') guard(down); else if (down) m === 'a' ? thrust() : m === 'v' ? volley() : ask(); return true;
}
export function step(dt) {
  if (!F) return; if (F.paused) return draw(); dt = Math.min(dt, .05); if (F.stop > 0) { F.stop -= dt; return draw(); }
  F.t += dt; F.s += dt; F.tip -= dt; F.hurt = Math.max(0, F.hurt - dt); F.shake = Math.max(0, F.shake - dt); F.vol = Math.max(0, F.vol - dt); F.word = Math.max(0, (F.word || 0) - dt); if (!F.guard) F.shield = Math.min(1, F.shield + dt * .22);
  if (F.st === 'hit') { if (!F.done && F.s > .1) { F.done = true; const f = F.foes.filter(f => f.hp > 0 && f.x > F.x - .2 && f.x - F.x < REACH + .25).sort((a, b) => a.x - b.x)[0]; if (f) strike(f, 1); } if (F.s > .36) { F.st = 'idle'; F.s = 0; } }
  else if (F.st === 'hurtp') { if (F.s > .32) F.st = 'idle'; } else if (!F.over) { const v = F.dir * (F.guard ? 1.1 : 3.1), wall = Math.min(8.6, ...F.foes.filter(f => f.hp > 0).map(f => f.x - .7)); if (v) F.x = clamp(F.x + v * dt, .7, Math.max(F.x, wall)); F.walk += Math.abs(v) * dt; }
  if (F.rain > 0 && (F.rain -= dt) <= 0) { const l = F.foes.filter(f => f.hp > 0 && f.x < 10.4), a = l.filter(f => f.k === 'a'); (a.length ? a : l.slice(0, 2)).forEach(f => strike(f, 1)); }
  const near = F.foes.filter(f => f.hp > 0 && f.k === 'b').sort((a, b) => a.x - b.x); let busy = near.some(f => f.st === 'up' || f.st === 'cut');
  for (const f of F.foes) {
    f.s += dt; if (f.st === 'dead') continue; if (F.over) { f.st = f.st === 'cut' ? 'cut' : 'come'; continue; }
    if (f.st === 'hurt') { if (f.s > .34) { f.st = 'come'; f.s = 0; f.wait = .25 + rnd() * .5; } continue; }
    if (f.st === 'open') { if (f.s > 1.1) { f.st = 'come'; f.s = 0; } continue; }
    if (f.k === 'a') { const X = 8.9 - (F.foes.indexOf(f) % 2) * .7; if (f.x > X) { f.x -= 2 * dt; f.w += 2 * dt; f.s = 0; } else if (f.s > f.wait + 1.5) { F.arrows.push({ x: f.x - .7, y: 1.42, v: -8.5 }); F.snd.play('bow'); f.s = 0; f.wait = .8 + rnd() * 1.2; } continue; }
    const i = near.indexOf(f), d = f.x - F.x, want = CUT - .25 + i * 1.05;
    if (f.st === 'come') { f.wait -= dt; if (d > want) { const v = (f.boss ? 2.1 : 2.4) * (i ? .8 : 1); f.x -= v * dt; f.w += v * dt; } else if (d < want - .5) { f.x += 1.4 * dt; f.w += dt; } if (!busy && !i && d < CUT + .15 && f.wait <= 0) { f.st = 'up'; f.s = 0; f.heavy = f.boss && rnd() < .4; busy = true; F.snd.play('warn'); } }
    else if (f.st === 'up') { if (f.s > (f.heavy ? .85 : f.boss ? .48 : .6)) { f.st = 'cut'; f.s = 0; f.did = false; F.snd.play('swing'); f.x -= .25; } }
    else if (f.st === 'cut') { if (!f.did && f.s > .06) { f.did = true; if (f.x - F.x < CUT + .1) F.guard ? parry(f, f.heavy) : wound(f); } if (f.st === 'cut' && f.s > (f.heavy ? .75 : .5)) { f.st = 'come'; f.s = 0; f.wait = f.boss ? .35 + rnd() * .6 : .6 + rnd(); } }
  }
  for (const a of F.arrows) { if (a.ally) { a.t += dt; if (a.t > .75) a.end = 1; continue; } a.x += a.v * dt; if (Math.abs(a.x - F.x - .35) < .16 && !a.end) { a.end = 1; F.guard ? parry(null, false) : wound(); } if (a.x < -1) a.end = 1; }
  F.arrows = F.arrows.filter(a => !a.end); for (const p of F.fx) { p.t -= dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy -= 12 * dt; } F.fx = F.fx.filter(p => p.t > 0); F.foes = F.foes.filter(f => f.st !== 'dead' || f.s < 1.1);
  if (!F.over && !F.foes.some(f => f.hp > 0)) { if (F.boss) { F.over = 1.1; F.won = true; } else next(); }
  $('fhp').style.width = F.hp / F.max * 100 + '%'; $('ffo').style.width = clamp(left() / total(), 0, 1) * 100 + '%'; $('fv').querySelector('u').style.height = F.vol / F.volMax * 100 + '%'; $('fv').disabled = F.vol > 0; $('fg').style.setProperty('--s', F.shield); $('ftip').hidden = F.tip < 0;
  if (F.over && (F.over -= dt) <= 0) { const r = [F.won, F.hp, F.max - F.hp], f = F.end; stop(); return f(...r); } draw();
}
let W = 1, H = 1, D = 1; export function size() { const c = $('fcv'); if (!c) return; D = Math.min(1.75, devicePixelRatio || 1); W = c.clientWidth; H = c.clientHeight; c.width = W * D; c.height = H * D; }
function draw() {
  const c = $('fcv'); if (!c) return; if (Math.abs(c.clientWidth - W) > 1 || Math.abs(c.clientHeight - H) > 1) size(); const g = c.getContext('2d'), port = W < H, span = port ? 5.6 : 8.4, M = Math.min(W / span, H / (port ? 4.2 : 2.9)), vis = W / M, cam = clamp(F.x - vis * .3, 0, Math.max(0, 10.8 - vis)), gy = H * (port ? .66 : .80) + (F.boat ? Math.sin(F.t * 1.6) * M * .05 : 0);
  g.setTransform(D, 0, 0, D, 0, 0); g.fillStyle = '#10272e'; g.fillRect(0, 0, W, H); const sh = F.shake > 0 && !F.calm ? (Math.random() - .5) * F.shake * 26 : 0; g.save(); g.translate(sh, sh * .5);
  if (F.bg.naturalWidth) { const r = F.bg.naturalWidth / F.bg.naturalHeight, h = Math.max(gy / (F.boat ? .62 : .80), (W * 1.12) / r), w = h * r; g.drawImage(F.bg, -(w - W) * (.2 + .6 * cam / 10.8), gy - h * (F.boat ? .62 : .80), w, h); const b = gy + h * (F.boat ? .38 : .20); if (b < H) { g.fillStyle = F.boat ? '#174657' : '#3a3a22'; g.fillRect(0, b - 1, W, H - b + 1); } }
  const X = x => (x - cam) * M; if (F.boat) deck(g, X, gy, M); else { const q = g.createLinearGradient(0, gy - M * .3, 0, gy + M); q.addColorStop(0, 'rgba(60,45,25,0)'); q.addColorStop(1, 'rgba(40,28,14,.45)'); g.fillStyle = q; g.fillRect(-20, gy - M * .3, W + 40, H); }
  const put = (k, x, o = {}) => { const s = SPR[k], i = img(k); if (!s) return; const m = M / U * (o.z || 1); g.fillStyle = 'rgba(8,10,8,.34)'; g.beginPath(); g.ellipse(X(x), gy + 1, M * .42 * (o.z || 1), M * .09, 0, 0, 7); g.fill(); if (!i.naturalWidth) return; g.save(); g.translate(X(x), gy + (o.y || 0) * M); if (o.r) g.rotate(o.r); g.globalAlpha = o.a ?? 1; g.drawImage(i, s[0] * m, s[1] * m, s[2] * m, s[3] * m); g.restore(); };
  const gait = (w, a, b, idle) => [a, b][(w * 2.2 | 0) % 2];
  for (const f of [...F.foes].sort((a, b) => b.x - a.x)) {
    const z = f.boss ? 1.12 : 1; if (f.st === 'dead') { const q = Math.min(1, f.s * 3.2); put('b_hurt', f.x + q * .3, { r: q * 1.35, y: .05 * q, a: Math.min(1, (1.1 - f.s) * 3), z }); continue; }
    if (f.k === 'a') { put(f.st === 'hurt' ? 'b_hurt' : f.x > 9 ? gait(f.w, 'b_w1', 'b_w2') : 'archer', f.x); if (f.st !== 'hurt' && f.s > f.wait + .8) mark(g, X(f.x), gy - 2.15 * M, M, '#ffe27a'); continue; }
    put({ up: 'b_up', cut: 'b_hit', hurt: 'b_hurt', open: 'b_hurt' }[f.st] || gait(f.w, 'b_w1', 'b_w2'), f.x, { z }); if (f.st === 'up') mark(g, X(f.x), gy - 2.35 * M * z, M, f.heavy ? '#ff5a3c' : '#ffe27a');
    if (f.st === 'open') { g.strokeStyle = '#ffe9ad'; g.lineWidth = 3; for (let i = 0; i < 3; i++) { const a = F.t * 6 + i * 2.1; g.beginPath(); g.arc(X(f.x) + Math.cos(a) * M * .28, gy - 2 * M + Math.sin(a) * M * .07, M * .04, 0, 7); g.stroke(); } }
    if (f.boss) { g.fillStyle = '#0a2028'; g.fillRect(X(f.x) - M * .4, gy - 2.2 * M, M * .8, 5); g.fillStyle = '#c5402c'; g.fillRect(X(f.x) - M * .4, gy - 2.2 * M, M * .8 * f.hp / 6, 5); }
  }
  if (!(F.hurt > 0 && F.st !== 'hurtp' && (F.t * 14 | 0) % 2)) { const dead = F.hp <= 0; put(F.st === 'hit' ? (F.s < .08 ? 'p_idle' : 'p_hit') : F.st === 'hurtp' || dead ? 'p_hurt' : F.guard ? 'p_def' : F.dir && !F.over ? gait(F.walk, 'p_w1', 'p_w2') : 'p_idle', F.x + (F.st === 'hit' && F.s > .08 ? .22 : 0), dead ? { r: -Math.min(1.3, F.s * 2.6) } : {}); }
  if (F.st === 'hit' && F.s > .07 && F.s < .2) { g.strokeStyle = 'rgba(255,245,215,.8)'; g.lineWidth = M * .035; g.beginPath(); g.moveTo(X(F.x + 1.2), gy - 1.16 * M); g.lineTo(X(F.x + REACH + .15), gy - 1.2 * M); g.stroke(); }
  for (const f of F.foes) if (f.st === 'cut' && f.s < .16) { g.strokeStyle = f.heavy ? 'rgba(255,120,80,.85)' : 'rgba(255,255,255,.75)'; g.lineWidth = M * .05; g.beginPath(); g.arc(X(f.x - .1), gy - 1.15 * M, M * .95, 3.6, 4.9 - f.s * 4, true); g.stroke(); }
  g.lineCap = 'round'; for (const a of F.arrows) { let x = a.x, y = a.y, r = Math.PI; if (a.ally) { if (a.t < 0) continue; const k = a.t / .75; x = a.x + (a.to - a.x) * k; y = a.y * (1 - k) + 3.4 * 4 * k * (1 - k) * .5; r = -Math.atan2((-a.y + 6.8 * (1 - 2 * k)), a.to - a.x); } g.save(); g.translate(X(x), gy - y * M); g.rotate(r); g.strokeStyle = '#3a2a18'; g.lineWidth = Math.max(2, M * .025); g.beginPath(); g.moveTo(-M * .35, 0); g.lineTo(M * .3, 0); g.stroke(); g.fillStyle = '#dfe6e6'; g.beginPath(); g.moveTo(M * .42, 0); g.lineTo(M * .28, -M * .045); g.lineTo(M * .28, M * .045); g.fill(); g.fillStyle = '#efe6cf'; g.fillRect(-M * .37, -M * .035, M * .12, M * .07); g.restore(); }
  for (const p of F.fx) { g.globalAlpha = Math.min(1, p.t * 4); g.fillStyle = p.c; g.beginPath(); g.arc(X(p.x), gy - p.y * M, M * .035, 0, 7); g.fill(); } g.globalAlpha = 1;
  if (F.word > 0) { g.font = `700 ${Math.round(Math.max(20, M * .3))}px "Shippori Mincho",Georgia,serif`; g.textAlign = 'center'; g.lineWidth = 5; g.strokeStyle = '#0f2c34'; g.fillStyle = '#ffe9ad'; const x = clamp(X(F.x + .8), 110, W - 110), y = gy - 2.35 * M - (0.8 - F.word) * 30; g.strokeText(F.t_, x, y); g.fillText(F.t_, x, y); }
  if (F.hurt > .6) { g.fillStyle = `rgba(160,20,10,${(F.hurt - .6) * .8})`; g.fillRect(-20, -20, W + 40, H + 40); } g.restore();
}
function mark(g, x, y, M, c) { g.fillStyle = c; g.strokeStyle = '#1c0f08'; g.lineWidth = 3; g.beginPath(); g.moveTo(x - M * .07, y - M * .36); g.lineTo(x + M * .07, y - M * .36); g.lineTo(x + M * .025, y - M * .1); g.lineTo(x - M * .025, y - M * .1); g.closePath(); g.stroke(); g.fill(); g.beginPath(); g.arc(x, y - M * .02, M * .045, 0, 7); g.stroke(); g.fill(); }
function deck(g, X, gy, M) { // 舟べりと甲板
  const a = X(-1.2), b = X(12), h = M * .62, q = g.createLinearGradient(0, gy, 0, gy + h); q.addColorStop(0, '#8a6237'); q.addColorStop(.22, '#6d4a28'); q.addColorStop(1, '#2b1a0d'); g.fillStyle = q; g.fillRect(a, gy - M * .04, b - a, h); g.fillStyle = 'rgba(255,225,170,.35)'; g.fillRect(a, gy - M * .04, b - a, 2);
  g.strokeStyle = 'rgba(25,12,4,.55)'; g.lineWidth = 1.5; for (const y of [.12, .28, .44]) { g.beginPath(); g.moveTo(a, gy + y * M); g.lineTo(b, gy + y * M); g.stroke(); } for (let i = -1; i < 12; i++) { g.beginPath(); const x = X(i + .37); g.moveTo(x, gy + .12 * M); g.lineTo(x, gy + .28 * M); g.stroke(); g.fillStyle = '#c9b184'; for (const k of [0, .06]) g.fillRect(X(i + .8) + k * M, gy + .2 * M, M * .025, M * .16); }
}
