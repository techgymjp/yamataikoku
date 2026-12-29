// 地図の動物。倭の地は原文どおり「牛馬虎豹羊鵲なし」、猿と黒雉はあり。牛・馬・虎・鵲は韓の側にだけいる。
const h = (a, b, s) => Math.abs(Math.sin(a * 127.1 + b * 311.7 + s * 74.7) * 43758.5453) % 1;
// 種: [絵, 数の下限, 上限, 大きさ, 広がり(m), 逃げるか]
const KIND = { horse: [['horse', 'bay'], 3, 5, 1, 4, 1], cow: [['cow', 'cow2'], 2, 4, 1, 4, 0], deer: [['deer', 'doe', 'doe'], 3, 6, 1.1, 3.6, 1], boar: [['boar'], 2, 3, 1.15, 2.4, 1], tiger: [['tiger'], 1, 1, 1.15, 1, 1], ape: [['ape'], 3, 5, 1.6, 2.6, 1], pheasant: [['pheasant'], 1, 2, 1.7, 2, 1], magpie: [['magpie'], 2, 3, 2, 2, 1], crane: [['crane'], 2, 5, 1.15, 3, 1], duck: [['duck'], 1, 3, 1.5, 3, 0], dolphin: [['dolphin'], 2, 4, 1.25, 3.4, 0], gull: [['gullf'], 2, 4, 1.3, 5, 0], hawk: [['hawkf'], 1, 1, 1.35, 1, 0] };
const LOW_H = [['horse', .24], ['cow', .24], ['magpie', .16], ['deer', .12], ['pheasant', .10], ['crane', .14]], HIGH_H = [['deer', .36], ['tiger', .14], ['boar', .22], ['pheasant', .12], ['hawk', .16]];
const LOW_W = [['deer', .30], ['crane', .26], ['pheasant', .20], ['boar', .10], ['hawk', .14]], HIGH_W = [['ape', .30], ['deer', .30], ['boar', .22], ['pheasant', .08], ['hawk', .10]];
export class Fauna {
  constructor(view, lonlat) { this.v3 = view; this.ll = lonlat; this.map = new Map(); this.list = []; this.key = ''; this.flock = null; }
  han(x, z) { const [lon, lat] = this.ll(x, z); return lon < 129.75 && (lat > 34.75 || lon < 127.6 && lat > 33); }
  make(c, i, j, se) { // ひと升に一群れ。場所と種は升の番号で決まる
    const V = this.v3; if (h(i, j, c) > .72) return null;
    for (let q = 0; q < 4; q++) {
      const x = (i + .15 + .7 * h(i, j, q + 1.3)) * c, z = (j + .15 + .7 * h(j, i, q + 5.1)) * c, w = V.raw(x, z), m = w[0] * w[0] / 26, r = h(i, j, 9.7); let k;
      if (w[1] < -.5) k = w[1] < -2.2 ? (r < .5 ? 'dolphin' : r < .8 ? 'gull' : null) : r < .4 ? 'gull' : r < .75 && se > 1 ? 'duck' : null;
      else if (w[1] > .8 && w[2] < -.35) { let s = 0; for (const [n, p] of this.han(x, z) ? (m < 60 ? LOW_H : HIGH_H) : m < 60 ? LOW_W : HIGH_W) if (r < (s += p)) { k = n; break; } if (k === 'crane' && se < 2) k = 'deer'; }
      if (!k) continue; const [im, a, b, sz, sp, shy] = KIND[k], n = a + Math.floor(h(i, j, 3.3) * (b - a + 1));
      return { k, x, z, sz, shy, ox: 0, oz: 0, run: 0, m: Array.from({ length: n }, (_, e) => { const an = e * 2.4 + r * 6, d = sp * Math.sqrt((e + .3) / n); return { s: im[e % im.length], x: Math.cos(an) * d, z: Math.sin(an) * d * .8, p: h(i + e, j, 6.1) * 2, q: h(j, i + e, 2.2) }; }) };
    }
    return null;
  }
  scan() { // 見えている升を選ぶ
    const V = this.v3, v = V.v; if (v.d > 125) { this.list = []; this.key = ''; return; }
    const c = 2 ** Math.round(Math.log2(v.d * .30)), se = V.w4.indexOf(Math.max(...V.w4)), sn = Math.sin(v.yaw), cs = Math.cos(v.yaw), fx = v.x - sn * v.d * .25, fz = v.z - cs * v.d * .25, a = Math.round(fx / c), b = Math.round(fz / c), key = `${c},${a},${b},${se}`; if (key === this.key) return; this.key = key;
    if (this.map.size > 400) this.map.clear(); const L = this.list = [], R = V.lite ? 3 : 5;
    for (let j = b - R; j < b + R; j++) for (let i = a - R; i < a + R; i++) { const k = `${c},${i},${j},${se}`; if (!this.map.has(k)) this.map.set(k, this.make(c, i, j, se)); const o = this.map.get(k); if (o) L.push(o); }
  }
  spots() { return this.list.filter(o => o.m[0].s.slice(-1) !== 'f'); }
  draw(C, dt, U) {
    const V = this.v3, v = V.v, t = V.calm ? 0 : V.t, cs = Math.cos(v.yaw), sn = Math.sin(v.yaw), P = V.party, nt = V.mat.uniforms.uNight.value, L = [], fade = v.d > 95 ? (125 - v.d) / 30 : 1; C.reset(); this.scan();
    const put = (k, x, z, up, u, f, y) => L.push([x * sn + z * cs, k, x, (y ?? Math.max(0, V.height(x, z))) + up, z, u, f]);
    for (const o of this.list) {
      if (o.k === 'gull' || o.k === 'hawk') { if (nt > .5) continue; for (const m of o.m) { const u = U * o.sz * fade, a = t * (o.k === 'hawk' ? .32 : .5) * (.8 + m.q * .4) + m.p * 3.14, r = (o.k === 'hawk' ? 5 : 3.5 + m.q * 2) * u, x = o.x + m.x * u + Math.cos(a) * r, z = o.z + m.z * u + Math.sin(a) * r, fl = Math.sin(a) * cs + Math.cos(a) * sn > 0, g = (t * .22 + m.p) % 1 < (o.k === 'hawk' ? .15 : .45) ? 'umdm'[(t * 7 + m.q * 4 | 0) % 4] : 'm'; put(`a_${m.s}_${g}`, x, z, (5 + m.q * 2) * u, u, fl); } continue; }
      if (V.sites.some(q => Math.hypot(q.x - o.x, q.z - o.z) < v.d * .11)) continue;
      const u = U * o.sz * fade; let run = 0;
      if (o.shy && !P.hide && !P.boat) { // 旅の一行が近づくと逃げる
        const dx = o.x + o.ox - P.x, dz = o.z + o.oz - P.z, d = Math.hypot(dx, dz) || 1; if (d < v.d * .10 && P.go) { const e = Math.min(dt, .1) * U * 6 / d, nx = o.ox + dx * e, nz = o.oz + dz * e, w = V.raw(o.x + nx, o.z + nz); if (w[1] > .6 && w[2] < -.2) { o.ox = nx; o.oz = nz; run = dx * cs - dz * sn >= 0 ? 1 : -1; } }
      }
      for (const m of o.m) {
        const X = o.x + o.ox + m.x * u, Z = o.z + o.oz + m.z * u;
        if (o.k === 'dolphin') { const f = (t / (4.2 + m.q) + m.p) % 1 * 5, r = 2.6 * (f - .7); if (f > 1.4) { if (!V.calm) continue; } const fr = f < .4 ? 0 : f < .95 ? 1 : 2; put(`a_dolphin_${V.calm ? 1 : fr}`, X + cs * r * u, Z - sn * r * u, 0, u, false, 0); continue; }
        if (o.k === 'duck') { const a = Math.sin(t * .12 + m.p * 3) * 1.6; put('a_duck_s', X + cs * a * u, Z - sn * a * u, Math.sin(t * 1.6 + m.p * 5) * .03 * u, u, Math.cos(t * .12 + m.p * 3) < 0, 0); continue; }
        // 歩いて、草をはみ、向きを変えてまた歩く
        const f = (t / (11 + m.q * 6) + m.p) % 2, half = f % 1, back = f >= 1, walk = half < .34, g = walk ? half / .34 : 1, reach = o.k === 'tiger' ? 7 : 2.6, s = (back ? 1 - g : g) * reach, x = X + cs * s * u, z = Z - sn * s * u, st = 'ab'[(t * (run ? 7 : o.k === 'tiger' ? 1.6 : 2.4) + m.q * 2 | 0) % 2]; let k, w = V.raw(x, z); if (w[1] < .35 || w[2] > -.1) continue;
        if (o.k === 'pheasant' || o.k === 'magpie' || o.k === 'crane') k = o.k === 'magpie' ? 's' : (t * .35 + m.p * 2) % 1 < .5 ? 'g' : 's'; else if (run || walk) k = st; else k = o.k === 'ape' ? 's' : o.k === 'tiger' ? 'a' : (t * .09 + m.p) % 1 < .75 ? 'g' : 'a';
        const hop = run || walk ? Math.abs(Math.sin(t * (run ? 11 : 4) + m.q * 9)) * (run ? .16 : .03) : 0; put(`a_${m.s}_${k}`, x, z, hop * u, u, run ? run < 0 : back);
      }
    }
    // 里の犬
    if (v.d < 80) V.sites.forEach((q, i) => { if (Math.hypot(q.x - v.x, q.z - v.z) > v.d * 1.3) return; for (let e = 0; e < 2; e++) { const u = U * .6, f = (t / 9 + h(i, e, 1)) % 2, g = Math.min(1, (f % 1) / .4), s = (f >= 1 ? 1 - g : g) * 5 - 2.5, a = i * 2.1 + e * 2.6, x = q.x + Math.cos(a) * v.d * .055 + cs * s * u, z = q.z + Math.abs(Math.sin(a)) * v.d * .05 + v.d * .012 - sn * s * u, w = V.raw(x, z); if (w[1] > .35 && w[2] < -.12) put(`a_dog_${f % 1 < .4 ? 'ab'[(t * 5 + e | 0) % 2] : 'g'}`, x, z, 0, u, f >= 1); } });
    // 空を渡る群れ。秋と冬は鶴と鴨
    if (!V.calm && v.d < 110 && nt < .6) {
      const n = Math.floor(V.t / 48); if (!this.flock || this.flock.n !== n) { const se = V.w4.indexOf(Math.max(...V.w4)); this.flock = { n, k: se > 1 ? (n % 2 ? 'duckf' : 'cranef') : V.raw(v.x, v.z)[1] < 0 ? 'gullf' : null, x: v.x, z: v.z, d: v.d, r: n % 3 ? 1 : -1 }; }
      const F = this.flock, q = (V.t / 48 % 1) * 3.4 - 1.7, u = U * (F.k === 'cranef' ? 1.1 : 1.6); if (F.k && F.d / v.d < 1.6 && v.d / F.d < 1.6) for (let i = 0; i < 7; i++) { const a = (i + 1 >> 1), b = i % 2 ? 1 : -1, r = q * F.d * F.r - a * 1.5 * u * F.r, x = F.x + cs * r + sn * (a * b * 1.2 * u - F.d * .12), z = F.z - sn * r + cs * (a * b * 1.2 * u - F.d * .12); put(`a_${F.k}_${'umdm'[(V.t * (F.k === 'cranef' ? 4 : 9) + i * .7 | 0) % 4]}`, x, z, v.d * .13, u, F.r < 0, 0); }
    }
    L.sort((a, b) => a[0] - b[0]); for (const [, k, x, y, z, u, f] of L) C.add(k, x, y, z, u, f); C.done();
  }
}
