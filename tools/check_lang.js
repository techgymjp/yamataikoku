// 使い方: node tools/check_lang.js [言語コード...]  日本語の原本と、鍵・配列の長さ・差し込み記号が一致するかを調べる
const fs = require('fs'), D = __dirname + '/../lang/', ja = JSON.parse(fs.readFileSync(D + 'ja.json', 'utf8'));
const list = process.argv.slice(2).length ? process.argv.slice(2) : fs.readdirSync(D).filter(f => f.endsWith('.json')).map(f => f.slice(0, -5));
let bad = 0;
for (const l of list) {
  const e = []; let o; try { o = JSON.parse(fs.readFileSync(D + l + '.json', 'utf8')); } catch (x) { console.log(l, 'NG', x.message); bad++; continue; }
  const ph = s => (s.match(/\{\w+\}/g) || []).sort().join();
  (function cmp(a, b, p) {
    if (typeof a === 'string') { if (typeof b !== 'string' || !b.trim()) e.push(p + ' が空'); else { if (ph(a) !== ph(b)) e.push(p + ' 記号 ' + ph(a) + ' / ' + ph(b)); if (!/^(ja|zh-Hant)$/.test(l) && /[぀-ヿ]/.test(b)) e.push(p + ' に仮名が残る'); if (/<[a-z]/i.test(b)) e.push(p + ' にHTML'); } return; }
    if (!b || typeof b !== 'object') return e.push(p + ' がない');
    for (const k of Object.keys(a)) cmp(a[k], b[k], p + '.' + k); for (const k of Object.keys(b)) if (!(k in a)) e.push(p + '.' + k + ' は余分');
  })(ja, o, l);
  console.log(l, e.length ? 'NG ' + e.length + '\n  ' + e.slice(0, 20).join('\n  ') : 'ok'); bad += e.length;
}
process.exit(bad ? 1 : 0);
