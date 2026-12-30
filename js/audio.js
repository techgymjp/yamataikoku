// 音。始まる前にすべて読み込み、復号まで済ませる。
// 曲(TUNES)は一度に一つだけ流す。読み込みは始めに済ませ、復号は使うときに行い、鳴り終えたら捨てて記憶を空ける
export const TUNES = ['bgm', 'title', 'voyage', 'town', 'seek', 'squall', 'queen', 'war', 'c_kuya', 'c_tsushima', 'c_iki', 'c_matsuro', 'c_ito', 'c_na', 'c_fumi'];   // c_ は国ごとの曲
const LOOP = { c_kuya: 19.2, c_tsushima: 20, c_iki: 21.12, c_matsuro: 20.16, c_ito: 21.6, c_na: 21.28, c_fumi: 21, title: 28.8, voyage: 27.84, town: 34.56, seek: 29.44, squall: 12.8, queen: 29.44, bgm: 46.08, sea: 12, land: 12, cicada: 12, insect: 12, winter: 12, war: 6.4 };
export const NAMES = ['bgm', 'title', 'voyage', 'town', 'seek', 'squall', 'queen', 'night', 'c_kuya', 'c_tsushima', 'c_iki', 'c_matsuro', 'c_ito', 'c_na', 'c_fumi', 'e_koromo', 'e_teshoku', 'e_hadashi', 'e_mo', 'e_sake', 'e_haku', 'e_ine', 'e_ichi', 'e_hei', 'sea', 'land', 'cicada', 'insect', 'winter', 'war', 'hit', 'hurt', 'tap', 'arrive', 'flag', 'storm', 'swing', 'block', 'bow', 'warn'];
const VOL = { c_kuya: 0.25, c_tsushima: 0.26, c_iki: 0.24, c_matsuro: 0.28, c_ito: 0.27, c_na: 0.33, c_fumi: 0.21, e_koromo: 0.27, e_teshoku: 0.36, e_hadashi: 0.46, e_mo: 0.43, e_sake: 0.33, e_haku: 0.58, e_ine: 0.41, e_ichi: 0.47, e_hei: 0.37, title: .26, voyage: .23, town: .3, seek: .3, squall: .36, queen: .27, night: .4, bgm: .34, sea: .4, land: .16, cicada: .1, insect: .12, winter: .14, war: .5, hit: .5, hurt: .6, tap: .22, arrive: .5, flag: .7, storm: .7, swing: .35, block: .5, bow: .4, warn: .28 };
let ac, master, buf = {}, on = {}, raw = {}, cur = null, node = null, pos = {}, wait = 0; export let muted = false;
export async function loadAudio(step) {
  const C = window.AudioContext || window.webkitAudioContext; if (!C) { NAMES.forEach(step); return; }
  try { ac = new C(); master = ac.createGain(); master.connect(ac.destination); } catch { NAMES.forEach(step); return; }
  await Promise.all(NAMES.map(async n => { try { const r = await fetch(`assets/audio/${n}.mp3`), a = await r.arrayBuffer(); if (!r.ok) throw 0; if (TUNES.includes(n)) raw[n] = a; else buf[n] = await decode(a); } catch {} step(); }));
}
const decode = a => new Promise((k, x) => ac.decodeAudioData(a, k, x));
export const wake = () => ac?.state === 'suspended' && ac.resume();
export function setMute(m) { muted = m; if (master) master.gain.value = m ? 0 : 1; }
export function play(n) { if (!buf[n]) return; const s = ac.createBufferSource(), g = ac.createGain(); s.buffer = buf[n]; g.gain.value = VOL[n]; s.connect(g).connect(master); s.start(); }
export function loop(n, want) { // 滑らかに入り、滑らかに消える
  if (!buf[n]) return; const o = on[n], t = ac.currentTime;
  if (want && !o) { const s = ac.createBufferSource(), g = ac.createGain(); s.buffer = buf[n]; s.loop = true; s.loopStart = .1; s.loopEnd = .1 + LOOP[n]; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(VOL[n], t + 1.2); s.connect(g).connect(master); s.start(0, .1); on[n] = { s, g }; }
  if (!want && o) { o.g.gain.cancelScheduledValues(t); o.g.gain.setValueAtTime(o.g.gain.value, t); o.g.gain.linearRampToValueAtTime(0, t + 1); o.s.stop(t + 1.1); on[n] = null; }
}
// 曲を替える。前の曲は消えていき、次に同じ曲へ戻ったときは続きから流れる
export function tune(n, delay = 0) {
  if (n === cur || !ac) return; cur = n; clearTimeout(wait); const o = node, t = ac.currentTime; node = null;
  if (o) { pos[o.n] = (o.from + t - o.t) % LOOP[o.n]; o.g.gain.cancelScheduledValues(t); o.g.gain.setValueAtTime(o.g.gain.value, t); o.g.gain.linearRampToValueAtTime(0, t + 1.1); o.s.stop(t + 1.2); }
  if (n && raw[n]) wait = setTimeout(async () => {
    let b; try { b = await decode(raw[n].slice(0)); } catch { return; } if (cur !== n || node) return;
    const s = ac.createBufferSource(), g = ac.createGain(), t = ac.currentTime, from = n === 'war' || n === 'squall' ? 0 : pos[n] || 0; s.buffer = b; s.loop = true; s.loopStart = .1; s.loopEnd = .1 + LOOP[n];
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(VOL[n], t + (n === 'war' ? .25 : 1.4)); s.connect(g).connect(master); s.start(0, .1 + from); node = { n, s, g, t, from };
  }, delay);
}
export const tuneNow = () => node?.n || '';
export function hush(sec) { if (!node) return; const g = node.g.gain, t = ac.currentTime, v = VOL[node.n]; g.cancelScheduledValues(t); g.setValueAtTime(g.value, t); g.linearRampToValueAtTime(v * .12, t + .3); g.setValueAtTime(v * .12, t + sec); g.linearRampToValueAtTime(v, t + sec + 1.5); } // 短い調べの間だけ小さく
export const playing = () => Object.keys(on).filter(n => on[n]);
export const suspend = h => { if (ac) h ? ac.suspend() : ac.resume(); };
