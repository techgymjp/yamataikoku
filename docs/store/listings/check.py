# 掲載文の文字数を確かめ、listings.json と release-notes.json を作る: python3 check.py
import glob, json, os, re
D = os.path.dirname(os.path.abspath(__file__)); L, N, bad = {}, {}, 0
for f in sorted(glob.glob(D + '/src/*.txt')):
    k = os.path.basename(f)[:-4]; t, s, n, b = open(f).read().rstrip('\n').split('\n', 3); b = b.strip()
    ok = len(t) <= 30 and len(s) <= 80 and len(n) <= 500 and 3000 <= len(b) <= 4000 and not re.search(r'[\U0001F300-\U0001FAFF]', t + s + b); bad += not ok
    print(k, len(t), len(s), len(b), '' if ok else 'NG'); L[k] = dict(title=t, short=s, full=b); N[k] = n
json.dump(L, open(D + '/listings.json', 'w'), ensure_ascii=False, indent=1); json.dump(N, open(D + '/../release-notes.json', 'w'), ensure_ascii=False, indent=1)
raise SystemExit(bad > 0)
