// 人物と情景。絵は tools/render_scenes.js が作った assets/scene/ の画像を並べる。人物は足元が原点、背丈およそ100。
const SCENE = { s: 0, i: 2 };                                       // 今の季節と時刻。game.js が書きかえる
const LEFT = new Set(['man_beard', 'woman', 'woman_white', 'woman_red', 'chief', 'wei_blue', 'wei_green', 'wei_brown', 'guard', 'monkey']);
const sprite = (k, x, y, s = 1, flip = false, cut = '') => {
  const b = SPR[k];
  return `<g transform="translate(${x} ${y}) scale(${flip ? -s : s} ${s})"><ellipse class="sh" cx="${(b[0] + b[2] / 2).toFixed(1)}" cy="-1" rx="${(b[2] * .46).toFixed(1)}" ry="${Math.min(7, 2 + b[2] * .05).toFixed(1)}" fill="#0c120c" opacity=".34"/><image href="assets/scene/${k}.webp" x="${b[0]}" y="${b[1]}" width="${b[2]}" height="${b[3]}"${cut}/></g>`;
};
const pose = {
  man: (o, x) => o.cloth ? 'man_white' : o.pose ? 'man_' + o.pose : x > 200 ? 'man_beard' : 'man',
  woman: o => ({ '#efe9d8': 'woman_white', '#c4593c': 'woman_red', '#e6dcc0': 'woman_hemp' })[o.cloth] || 'woman',
  wei: o => ({ '#3a4f7a': 'wei_blue', '#3e6a52': 'wei_green', '#7a5a2c': 'wei_brown' })[o.robe] || (o.box ? 'wei_box' : o.scroll ? 'wei_scroll' : o.beard ? 'wei' : 'wei_plain'),
};
// 画面の中ほどを向かせる
const at = (f, x, y, s = 1, o = {}) => {
  const k = pose[f] ? pose[f](o, x) : f;
  return sprite(k, x, y, s, f !== 'queen' && LEFT.has(k) !== x > 200, f === 'diver' ? '' : ' data-man=""');
};
const PROP = {
  ...Object.fromEntries(['hut', 'store', 'tower', 'pine', 'mound', 'jars', 'tray', 'fire', 'bone', 'monkey', 'pheasant'].map(k => [k, (x, y, s = 1) => sprite(k, x, y, s, k !== 'bone' && k !== 'tray' && x > 200 && !LEFT.has(k))])),
  boat: (x, y, s = 1) => sprite('boat', x, y + 6 * s, s, false, ' data-boat=""'),
  grass: (x, y, n = 9) => Array.from({ length: n * 7 }, (_, i) => { const r = Math.abs(Math.sin(i * 12.9) * 437.5) % 1, q = Math.abs(Math.sin(i * 78.2) * 243.1) % 1, h = 22 + 34 * r, b = (q - .5) * 22, X = x + (i + q) * 9 / 7, Y = y + 5 * q; return `<path d="M${X.toFixed(1)} ${Y.toFixed(1)}q${(b * .15).toFixed(1)}-${(h * .6).toFixed(1)} ${b.toFixed(1)}-${h.toFixed(1)}q${(-b * .55).toFixed(1)} ${(h * .45).toFixed(1)} ${(1.7 - b).toFixed(1)} ${h.toFixed(1)}z" fill="${['#6f8436', '#4a6428', '#8c8d48', '#38501f'][i % 4]}"/>`; }).join(''),
};
let sceneId = 0;
function scene(bg, body, label = '') {
  const id = 'c' + ++sceneId, sea = bg === 'sea' || bg === 'storm', file = 'bg_' + bg + (bg === 'village' || bg === 'forest' ? SCENE.s : '');
  const tint = bg === 'hall' || bg === 'storm' ? '' : ['#fbd3bc', '', '', '#fbc79c', '#7688ba'][SCENE.i];
  // 水の上では船底と、船に乗る人の足元を隠す
  if (sea) body = body.replaceAll(/<ellipse class="sh"[^>]*\/>(?=<image[^>]*data-man)/g, '').replaceAll('data-boat=""', `clip-path="url(#${id}b)"`).replaceAll('data-man=""', `clip-path="url(#${id}m)"`).replaceAll('class="sh"', 'class="wa"');
  return `<svg class="scene" viewBox="0 0 400 200" role="img" aria-label="${label}" preserveAspectRatio="xMidYMax slice"><defs><clipPath id="${id}b" clipPathUnits="objectBoundingBox"><path d="M0 0h1v.955H0z"/></clipPath><clipPath id="${id}m" clipPathUnits="objectBoundingBox"><path d="M0 0h1v.87H0z"/></clipPath></defs><image href="assets/scene/${file}.webp" width="400" height="200" preserveAspectRatio="none"/>${body}${tint ? `<path d="M0 0h400v200H0z" fill="${tint}" style="mix-blend-mode:multiply"/>` : ''}</svg>`;
}
const SCENES = () => [...Object.keys(SPR), ...['sea', 'storm', 'shore', 'hall', ...[0, 1, 2, 3].flatMap(i => ['village' + i, 'forest' + i])].map(k => 'bg_' + k)].map(k => `assets/scene/${k}.webp`);
