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
| `js/world.js` | 国の位置、経路探索 |
| `js/text.js` | 倭人伝の原文と行程 |
| `lang/` | 20言語の文言。`node tools/check_lang.js` で抜けを調べる |
| `tools/` | 地形(`fetch_tiles.sh` → `build_terrain.py`)、音(`build_audio.py`)、風俗の情景の背景と物(`render_scenes.js`)、人物(`render_people.py`、`render_scenes.js` の人物は使わない)、立体地図の木・里・田畑・舟と林の背景(`render_map.py`、`--pack` で `assets/map-*.webp` と `js/atlas.js`)の生成 |

## 使用しているもの

- 標高: [Terrain Tiles on AWS](https://registry.opendata.aws/terrain-tiles/)([出典](https://github.com/tilezen/joerd/blob/master/docs/attribution.md))
- 描画: [three.js](https://threejs.org/)(MIT、`js/vendor/three.LICENSE`)
- 人物の体: [MakeHuman / MPFB2](https://static.makehumancommunity.org/) の人体データ(CC0)を [Blender](https://www.blender.org/) で着付けて描画
- 書体: Shippori Mincho、Yuji Syuku(Google Fonts、SIL OFL)
