# Google Play ストア掲載情報

パッケージ名: `jp.techgym.yamataikoku`。登録と申請は `techgymjp/play-publisher` の Actions で行います。

| もの | 場所 | 作り方 |
| --- | --- | --- |
| 掲載文(20言語) | `listings/src/<言語>.txt` | 1行目=アプリ名(30字以内)、2行目=簡単な説明(80字以内)、3行目=リリースノート、4行目から=詳しい説明(3,000〜4,000字) |
| 登録用の掲載文 | `listings/listings.json`、`release-notes.json` | `python3 docs/store/listings/check.py`(字数も確かめる) |
| 画面写真 1080×1920 | `play/<言語>/screenshots/` | `node scripts/shots.js [言語,...]` |
| フィーチャー グラフィック 1024×500 | `play/<言語>/feature-graphic.png` | 同上 |
| アイコン 512×512 | `play/icon-512.png` | `node scripts/icons.js` |

## Play Console の画面で入力するもの(最初の一度だけ)

| 項目 | 内容 |
| --- | --- |
| 種類・価格 | ゲーム、無料 |
| カテゴリ | アドベンチャー |
| プライバシーポリシー | https://techgym.jp/privacy-policy/ |
| アプリのアクセス権 | 制限なし |
| 広告 | 含む |
| 広告 ID | 使用する(広告またはマーケティング、アナリティクス) |
| ターゲットユーザー | 13 歳以上 |
| レーティングの材料 | 矛・刀・弓で賊と戦う場面あり。血の表現、課金、利用者どうしのやりとりはなし。賭博なし。倭人が酒を好むという原文の紹介あり |
