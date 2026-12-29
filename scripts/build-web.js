// アプリに同梱するファイルを www/ にまとめる。アプリ用は --app を付ける(公開している Web 版は、まとめずにそのまま配信している)
const fs = require('fs'), path = require('path'), root = path.join(__dirname, '..'), out = path.join(root, 'www');
fs.rmSync(out, { recursive: true, force: true });
for (const i of ['index.html', 'style.css', 'js', 'lang', 'assets']) fs.cpSync(path.join(root, i), path.join(out, i), { recursive: true });
fs.rmSync(path.join(out, 'assets/ogp.jpg'), { force: true });
// Google Play 用のビルドでは本番の広告を使う
const mode = process.env.ADMOB_MODE === 'production' ? 'production' : 'test', app = process.argv.includes('--app');
fs.writeFileSync(path.join(out, 'js/ads-config.js'), `// ビルド時に生成\nwindow.AD_MODE = '${mode}';\n`);
const version = process.env.VERSION_CODE ? `v${process.env.VERSION_NAME || require('../package.json').version} (build ${process.env.VERSION_CODE})` : 'dev';
fs.writeFileSync(path.join(out, 'js/build-info.js'), `// ビルド時に生成\nwindow.APP_VERSION = '${version}';\n`);
if (app) { // 試験用の入り口などは隠すのではなく、ファイルから取り除く
  const edit = (f, g) => { f = path.join(out, f); const a = fs.readFileSync(f, 'utf8'), b = g(a); if (a === b) throw Error('変わらない: ' + f); fs.writeFileSync(f, b); };
  edit('js/game.js', s => s.split('\n').filter(l => !l.includes('@web-only')).join('\n'));
  edit('index.html', s => s.replace(/<link rel="stylesheet" href="https:\/\/fonts[^>]*>/, '<link rel="stylesheet" href="assets/font/font.css">').split('\n').filter(l => !/property="og:|name="twitter:|rel="canonical"/.test(l)).join('\n'));   // 書体も同梱し、通信なしで遊べるように
} else fs.rmSync(path.join(out, 'assets/font'), { recursive: true, force: true });
console.log(`www/ (${app ? 'app' : 'web'}, 広告: ${mode}, 版: ${version})`);
