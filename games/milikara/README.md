# ミリカラ！ データ置き場

`games/milikara.html` と `games/milikara/milikara.js` が読み込む、楽曲「ボルケーの！」（音ノ瀬らこ）のデータです。

## ファイル構成

```
games/milikara/
  milikara.js            # ゲーム本体（採点・歌詞同期・共有）
  milikara.css           # 見た目
  volkeno-data.js        # 曲メタデータ・歌詞タイミング・notes（102音）
  volkeno_melody.mid     # 耳コピMIDI原本（Noteflight書き出し）
  audio/volkeno_inst.mp3 # 公式インスト音源
```

## notes の形式

`volkeno-data.js` の `window.MILIKARA_SONG.notes` に `{ t, d, midi }` の配列で書きます。

```js
{ t: 1.35, d: 0.30, midi: 65 }
```

* `t`: 音源上の開始秒
* `d`: 長さ（秒）
* `midi`: 音程（60 = C4）

`chartStatus` が `"ready"` かつ `notes` が1件以上あるとき採点モードが使えます。`"pending"` の場合は練習モードのみです。

## MIDI 原本から notes を作り直す

```sh
npm install midi-file-parser
node tools/noteflight2pitch.js games/milikara/volkeno_melody.mid --bpm 100 > notes.json
```

出力された配列を `volkeno-data.js` の `notes` に貼り付けます（現在の102音と一致することを確認済み）。

注意点:

* MIDI内のテンポメタは 30→120 BPM ですが、音符グリッドと歌詞の位置は **100 BPM** 換算で公式インストに一致します（`--bpm 100`）。
* Note Off が音符長の約90%で書かれているため、`--grid 60`（16分音符 = 0.15秒）へ切り上げて長さを揃え、次の音の開始位置で頭打ちにしています。
* 音源は先頭に1.2秒の無音があり、BPM 200 の音楽が始まります。`notes` の `t` は音源の秒にそのまま対応するため `offset` は 0 です。

## 歌詞

歌詞は公式歌詞PDFの10行を `lyrics` に `{ t, end, text }` で入れています。行の切り替えは次の行の開始位置で行い、最終行のみ余韻を0.3秒残します。MIDIには歌詞メタイベントがないため、フレーズ構造（イントロ → 4.8秒×3セクション → 間奏 → 最終行）に合わせてタイミングを設定しています。
