// 音。始まる前にすべて読み込み、復号まで済ませる。
const LOOP = { bgm: 46.08, sea: 12, land: 12, cicada: 12, insect: 12, winter: 12, war: 6.4 };
export const NAMES = ['bgm', 'sea', 'land', 'cicada', 'insect', 'winter', 'war', 'hit', 'hurt', 'tap', 'arrive', 'flag', 'storm', 'swing', 'block', 'bow', 'warn'];
const VOL = { bgm: .34, sea: .4, land: .16, cicada: .1, insect: .12, winter: .14, war: .5, hit: .5, hurt: .6, tap: .22, arrive: .5, flag: .7, storm: .7, swing: .35, block: .5, bow: .4, warn: .28 };
let ac, master, buf = {}, on = {}; export let muted = false;
export async function loadAudio(step) {
  const C = window.AudioContext || window.webkitAudioContext; if (!C) { NAMES.forEach(step); return; }
  try { ac = new C(); master = ac.createGain(); master.connect(ac.destination); } catch { NAMES.forEach(step); return; }
  await Promise.all(NAMES.map(async n => { try { const r = await fetch(`assets/audio/${n}.mp3`), a = await r.arrayBuffer(); buf[n] = await new Promise((k, x) => ac.decodeAudioData(a, k, x)); } catch {} step(); }));
}
export const wake = () => ac?.state === 'suspended' && ac.resume();
export function setMute(m) { muted = m; if (master) master.gain.value = m ? 0 : 1; }
export function play(n) { if (!buf[n]) return; const s = ac.createBufferSource(), g = ac.createGain(); s.buffer = buf[n]; g.gain.value = VOL[n]; s.connect(g).connect(master); s.start(); }
export function loop(n, want) { // 滑らかに入り、滑らかに消える
  if (!buf[n]) return; const o = on[n], t = ac.currentTime;
  if (want && !o) { const s = ac.createBufferSource(), g = ac.createGain(); s.buffer = buf[n]; s.loop = true; s.loopStart = .1; s.loopEnd = .1 + LOOP[n]; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(VOL[n], t + 1.2); s.connect(g).connect(master); s.start(0, .1); on[n] = { s, g }; }
  if (!want && o) { o.g.gain.cancelScheduledValues(t); o.g.gain.setValueAtTime(o.g.gain.value, t); o.g.gain.linearRampToValueAtTime(0, t + 1); o.s.stop(t + 1.1); on[n] = null; }
}
export const playing = () => Object.keys(on).filter(n => on[n]);
export const suspend = h => { if (ac) h ? ac.suspend() : ac.resume(); };
