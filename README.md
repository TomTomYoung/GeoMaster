# GeoMaster

HTML + JavaScriptで幾何描画を組み立てるための、依存関係なしの小型ワークベンチです。

[![Open In Colab](https://colab.research.google.com/assets/colab-badge.svg)](https://colab.research.google.com/github/TomTomYoung/GeoMaster/blob/main/colab/geomaster.ipynb)

## 使い方

「作例」を開くと、半径が等しい2円を使った正三角形を確認できます。URLの末尾に `?sample=triangle` を付けても開けます。

「点」は1回、線分・直線・半直線・円は2回タップします。吸着が有効なときは近くの端点、円の中心、方眼に揃います。「選択」では図形全体の移動や、選択中の端点と半径の調整ができます。数値でも変更できます。補助作図で生成した中点・交点・平行線・垂線は、その時点の座標で固定します。

2本指またはホイールで拡大縮小できます。右ボタン、中ボタン、Altキーを使ったドラッグ、または「移動」で表示範囲をずらします。「戻す」は2点目の入力待ちなら作図を中止します。確定後は全消去や読込も含めて80操作まで戻せます。Ctrl / Cmd + Z、Shift + Ctrl / Cmd + Z も使えます。

「保存・読込」から従来の配列形式でJSONを保存・復元できます。最大3000個、各座標や半径は絶対値1億以内です。SVGは現在の表示範囲だけを書き出し、補助の方眼と座標軸を含めません。

## ローカル実行

ES Modulesを使うため、ファイルを直接開かずHTTPサーバーから起動します。

```bash
python -m http.server 8000
```

ブラウザで `http://localhost:8000` を開きます。

## Google Colab

README上部の `Open In Colab` を押すか、次のURLを開きます。

```text
https://colab.research.google.com/github/TomTomYoung/GeoMaster/blob/main/colab/geomaster.ipynb
```

公開リポジトリなので、Colabからclone・pullするだけならGitHubトークンは不要です。

## テスト

Node.js 22.12 以降で `node --test tests/geometry.test.mjs` を実行します。PythonのPlaywrightとChromiumを導入した環境では `python tests/browser.py` でスマホ幅からPC幅までの一連の操作を検証できます。
