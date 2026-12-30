"""アプリに同梱する書体を、使う文字だけに絞って assets/font/ に作る(pip install fonttools brotli)。文言を変えたら作り直す。
使い方: python tools/build_fonts.py <ttf の置き場(yujisyuku_YujiSyuku-Regular.ttf ほか)>"""
import glob, os, sys; from fontTools import subset
R = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'); D = sys.argv[1]; rd = lambda p: open(p, encoding='utf-8').read(); import json
T = set(''.join(map(rd, [f'{R}/lang/ja.json', f'{R}/lang/zh-Hant.json', f'{R}/js/text.js', f'{R}/js/world.js', f'{R}/js/events.js', f'{R}/js/game.js', f'{R}/js/gala.js', f'{R}/js/i18n.js']))) | set(map(chr, range(32, 0x250))) | set('「」『』、。・…―ー〜？！（）：') ; N = set(''.join(json.load(open(f, encoding='utf-8'))['ui']['title'] for f in glob.glob(f'{R}/lang/*.json'))) | set(''.join(__import__('re').findall(r"\b[kq]: '([^']*)'", rd(f'{R}/js/gala.js'))))
for f, o, t in (('yujisyuku_YujiSyuku-Regular', 'yuji', N), ('shipporimincho_ShipporiMincho-Medium', 'mincho-500', T), ('shipporimincho_ShipporiMincho-Bold', 'mincho-700', T)):
    q = subset.Options(); q.flavor = 'woff2'; q.layout_features = ['*']; x = subset.load_font(f'{D}/{f}.ttf', q); s = subset.Subsetter(q); s.populate(unicodes=[ord(c) for c in t]); s.subset(x); subset.save_font(x, f'{R}/assets/font/{o}.woff2', q); print(o, os.path.getsize(f'{R}/assets/font/{o}.woff2'))
