/* ============================================================
   ミリカラ！ 曲データ
   曲: ボルケーの！ / 音ノ瀬らこ
   ============================================================

   notes の形式:
     { t: 開始秒, d: 長さ秒, midi: 音程(60 = C4) }

   MIDI から作る場合:
     node tools/midi2pitch.js melody.mid
     → 出力された JSON の配列を notes に貼り付け

   タイミングについて:
     この音源は 1.2 秒の無音のあと、BPM 200 の音楽が始まります。
     MIDI を 0 秒から作った場合は、offset に 1.2 を入れると
     全ノーツをまとめて 1.2 秒後ろへずらせます。

   chartStatus:
     "pending" = 音程データ準備中（練習モードのみ）
     "ready"   = 採点モードあり（notes が1件以上必要）
   ============================================================ */

window.MILIKARA_SONG = {
  id: "volkeno",
  title: "ボルケーの！",
  artist: "音ノ瀬らこ",
  artistImage: "../images/talents/rako.webp",
  audio: "milikara/audio/volkeno_inst.mp3",
  duration: 26.436,
  endTime: 24.8,
  bpm: 200,
  offset: 0,

  // "pending" = 音程データ準備中（練習モードのみ）
  // "ready"   = 採点モードあり
  chartStatus: "pending",

  // MIDI のトラック名でメロディを絞りたい場合に指定（null = 全トラック）
  chartTrack: null,

  lyrics: [
    { t: 2.4,  end: 3.5,  text: "ちょっと待って！" },
    { t: 3.6,  end: 5.9,  text: "どきどきハートとまんないの！" },
    { t: 6.0,  end: 8.3,  text: "アゲアゲのビートでジャックして" },
    { t: 8.4,  end: 10.7, text: "でもリミッターが足んないの！" },
    { t: 10.8, end: 13.1, text: "増すエントロピーに喰らっとして" },
    { t: 13.2, end: 15.5, text: "爆速連射のバリケーど！" },
    { t: 15.6, end: 17.9, text: "ちょっと貫いてしまうけれど" },
    { t: 18.0, end: 20.3, text: "はじける想いはボルケーの！" },
    { t: 20.4, end: 21.7, text: "ほらとっくにてっぺんOMG！" },
    { t: 22.8, end: 24.0, text: "はい、ちゃんとできたらもう一回！" }
  ],

  // 耳コピMIDIが届いたらここに入れる
  notes: [],

  credits: {
    song: "ボルケーの！",
    artist: "音ノ瀬らこ",
    agency: "ミリプロ",
    officialUrl: "https://www.youtube.com/watch?v=vY2U25oudsA",
    note: "公式インスト・歌詞を使用しています。"
  }
};
