# 邪馬台国への道

『魏志倭人伝』の記述を頼りに、魏の使節団となって邪馬台国を探す3Dの旅ゲームです。

**遊ぶ: https://techgymjp.github.io/yamataikoku/**

帯方郡から狗邪韓国・対海国・一大国・末盧国・伊都国・奴国・不弥国を順にたどり、残り千三百余里は自由に進みます。ここが邪馬台国だと思った所に旗を立てると旅が終わり、推定地を共有できます。1日 = 1分、40日で時間切れです。20言語に対応しています。

## 考え方

- **地形** 現代の標高データに、三世紀ごろの海面と海岸線・河口・旧河道の推定を重ねたものです。測量に基づく復元図ではありません。
- **比定地** 旁国などの位置は本作で採用した説です。諸説あります。
- **里程** 一里を約70〜100mとする短里の読みを主にし、魏の公定の里(約434m)と実際の道のりを並べて示します。合わない区間は合わないまま出します。
- **戸数** 原文の戸数に合わせて里の大きさと数を変えています。戸数の記されない国の大きさは推定です。
- **賊** 山賊・海賊は遊びのための創作で、倭人伝には出てきません。倭人伝はむしろ「盗竊せず」と記しています。

## 構成

ビルド不要の静的サイトです。`python3 -m http.server` などで配信すれば動きます。

| 場所 | 内容 |
| --- | --- |
| `js/game.js` | 進行、画面、判定、共有 |
| `js/view3d.js` | 立体の地形と人・船・里(three.js) |
| `js/fight.js` | 賊との戦い(指・鍵盤で動かす) |
| `js/fauna.js` | 地図の動物。原文の「牛馬虎豹羊鵲なし」に合わせ、牛・馬・虎・鵲は韓の側だけに置く |
| `js/ads.js` | 広告(アプリだけ。Web 版では動かない) |
| `js/world.js` | 国の位置、経路探索 |
| `js/text.js` | 倭人伝の原文と行程 |
| `lang/` | 20言語の文言。`node tools/check_lang.js` で抜けを調べる |
| `tools/` | 地形(`fetch_tiles.sh` → `build_terrain.py`)、音(`build_audio.py`)、風俗の情景の背景と物(`render_scenes.js`)、人物(`render_people.py`、`render_scenes.js` の人物は使わない)、立体地図の木・里・田畑・舟と林の背景(`render_map.py`、動物は `render_fauna.py`、`--pack` で `assets/map-*.webp` と `js/atlas.js`)の生成 |

## Android アプリ

[Capacitor](https://capacitorjs.com/) でゲームのファイルを同梱しています。通信がなくても遊べます。パッケージ名は `jp.techgym.yamataikoku` です。

動作確認用の APK(テスト広告、デバッグ署名)は、`main` に送るたびに作り直されます。

- リリース画面: https://github.com/techgymjp/yamataikoku/releases/tag/android-latest
- APK: https://github.com/techgymjp/yamataikoku/releases/latest/download/yamataikoku.apk

<img src="docs/apk-qr.png" alt="リリース画面の QR コード" width="180">

- 画面は縦向き・全画面。戻るボタンは、旅の間は一時停止、題と結果の画面では終了
- 別のアプリに切り替えると一時停止し、音も止まる
- プライバシーポリシー、広告の設定、版の番号は「遊び方」の終わりにある

| 広告 | 場面 |
| --- | --- |
| 帯 | 題・遊び方・一時停止・結果の画面 |
| 全画面 | 旅を始めるとき、題へ戻るとき、一時停止から再開するとき、もう一度旅に出るとき |
| リワード | 賊に負けたとき、最後まで見ると同じ賊と戦い直せる(一度の旅で5回まで。回数は結果と共有文に出る) |

- 広告ユニットの ID は `js/ads.js` の `production`、アプリ ID は `android/app/src/main/res/values/strings.xml` の `admob_app_id`。ID が空の種類は、本番のビルドでは出ません
- Google Play 用の署名付き AAB は、GitHub Secrets(`ANDROID_KEYSTORE_BASE64`、`ANDROID_KEYSTORE_PASSWORD`、`ANDROID_KEY_ALIAS`、`ANDROID_KEY_PASSWORD`)を登録すると `yamataikoku-release-aab` として Actions にできます
- 手元で作るとき: `npm ci` → `npm run android:sync` → `npm run android:open`
- アイコンと起動画面は `node scripts/icons.js`、ストアの画像は `node scripts/shots.js`、同梱の書体は `tools/build_fonts.py`。掲載文は [`docs/store/listing.md`](docs/store/listing.md)

## 使用しているもの

- 標高: [Terrain Tiles on AWS](https://registry.opendata.aws/terrain-tiles/)([出典](https://github.com/tilezen/joerd/blob/master/docs/attribution.md))
- 描画: [three.js](https://threejs.org/)(MIT、`js/vendor/three.LICENSE`)
- 人物の体: [MakeHuman / MPFB2](https://static.makehumancommunity.org/) の人体データ(CC0)を [Blender](https://www.blender.org/) で着付けて描画
- 書体: Shippori Mincho、Yuji Syuku(Google Fonts、SIL OFL)

## ライセンス

著作権はテックジム株式会社に帰属します(All rights reserved)。許可のない複製・改変・再配布と、サイトやアプリとしての公開・販売はできません。テックジムの受講生が学習のために複製・改変することは認めています。同梱している第三者のものは、それぞれのライセンスに従います。詳しくは [LICENSE](LICENSE) を見てください。
