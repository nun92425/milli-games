/* ============================================================
   ミリカラ！ - ボルケーの！ / game engine
   ============================================================ */
(function () {
  "use strict";

  var SONG = window.MILIKARA_SONG;
  if (!SONG) {
    console.error("[milikara] window.MILIKARA_SONG がありません。");
    return;
  }

  var GAME_NAME = "ミリカラ！";
  var GAME_ID = "milikara";
  var HISTORY_KEY = "milliGames_history";
  var SETTINGS_KEY = "milikara_settings_v1";
  var SHARE_URL = "https://milli-games.pages.dev/games/milikara.html";
  var SCORE_MAX = 100000;
  var HISTORY_MAX = 50;
  var NOTE_NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
  var LANE_MIN_MIDI = 48; // C3
  var LANE_MAX_MIDI = 84; // C6
  var LANE_FUTURE_SEC = 3.6;
  var LANE_NOW_X = 0.3;

  var GRADE_INFO = {
    perfect: { label: "PERFECT", points: 100, className: "is-perfect" },
    great:   { label: "GREAT",   points: 80,  className: "is-great" },
    good:    { label: "GOOD",    points: 50,  className: "is-good" },
    miss:    { label: "MISS",    points: 0,   className: "is-miss" }
  };

  var DEFAULTS = { sens: 0.012, offset: 0, volume: 0.9 };

  function $(id) { return document.getElementById(id); }
  function clamp(n, min, max) { return Math.max(min, Math.min(max, n)); }
  function numberOr(n, fallback) { return isFinite(Number(n)) ? Number(n) : fallback; }

  var el = {
    loading: $("loading-overlay"),
    screens: {
      home: $("screen-home"),
      game: $("screen-game"),
      result: $("screen-result")
    },
    micCard: $("mic-card"),
    micStatus: $("mic-status"),
    chartCard: $("chart-card"),
    chartStatus: $("chart-status"),
    modePill: $("mode-pill"),
    micPill: $("mic-pill"),
    modeNotice: $("mode-notice"),
    btnStart: $("btn-start"),
    btnMic: $("btn-mic"),
    btnMicLabel: $("btn-mic-label"),
    startSub: $("start-sub"),
    settingsCard: $("settings-card"),
    sensSlider: $("sens-slider"),
    sensValue: $("sens-value"),
    offsetSlider: $("offset-slider"),
    offsetValue: $("offset-value"),
    volumeSlider: $("volume-slider"),
    volumeValue: $("volume-value"),
    monitorNote: $("monitor-note"),
    monitorLevel: $("monitor-level"),
    audio: $("audio"),
    btnQuit: $("btn-quit"),
    btnPause: $("btn-pause"),
    btnResume: $("btn-resume"),
    btnPauseQuit: $("btn-pause-quit"),
    pauseOverlay: $("pause-overlay"),
    hudScore: $("hud-score"),
    hudAcc: $("hud-acc"),
    hudCombo: $("hud-combo"),
    stageMode: $("stage-mode"),
    lane: $("note-lane"),
    canvas: $("note-canvas"),
    laneGuide: $("lane-guide"),
    lyricPrev: $("lyric-prev"),
    lyricCurrent: $("lyric-current"),
    lyricNext: $("lyric-next"),
    lyricProgress: $("lyric-progress"),
    pitchNote: $("pitch-note"),
    pitchOct: $("pitch-oct"),
    pitchNeedle: $("pitch-needle"),
    pitchCaption: $("pitch-caption"),
    pitchTarget: $("pitch-target"),
    timeNow: $("time-now"),
    timeTotal: $("time-total"),
    progressFill: $("progress-fill"),
    judgeFlash: $("judge-flash"),
    resultEyebrow: $("result-eyebrow"),
    resultTitle: $("result-title"),
    rankMedal: $("rank-medal"),
    rankLetter: $("rank-letter"),
    resultScoreWrap: $("result-score-wrap"),
    resultScore: $("result-score"),
    resultAcc: $("result-acc"),
    resultCombo: $("result-combo"),
    resultPerfect: $("result-perfect"),
    resultMiss: $("result-miss"),
    resultStats: document.querySelector(".result-stats"),
    resultNote: $("result-note"),
    btnRetry: $("btn-retry"),
    btnHome: $("btn-home"),
    btnSave: $("btn-save"),
    btnShare: $("btn-share"),
    btnX: $("btn-x"),
    shareCanvas: $("share-canvas")
  };

  var ctx = el.canvas ? el.canvas.getContext("2d") : null;

  /* ============================================================
     設定
     ============================================================ */

  function loadSettings() {
    var raw = null;
    try { raw = JSON.parse(localStorage.getItem(SETTINGS_KEY) || "null"); } catch (e) {}
    return {
      sens: clamp(numberOr(raw && raw.sens, DEFAULTS.sens), 0.004, 0.05),
      offset: clamp(Math.round(numberOr(raw && raw.offset, DEFAULTS.offset) / 10) * 10, -300, 300),
      volume: clamp(numberOr(raw && raw.volume, DEFAULTS.volume), 0, 1)
    };
  }

  function saveSettings() {
    try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(state.settings)); } catch (e) {}
  }

  var state = {
    screen: "home",
    settings: loadSettings(),
    chart: [],
    chartReady: false,
    running: false,
    paused: false,
    scoring: false,
    demo: false,
    micReady: false,
    micError: "",
    audioReady: false,
    startedAt: 0,
    pauseStartedAt: 0,
    raf: 0,
    monitorRaf: 0,
    currentNoteIndex: 0,
    noteResults: [],
    samples: [],
    points: 0,
    judged: 0,
    perfect: 0,
    great: 0,
    good: 0,
    miss: 0,
    combo: 0,
    maxCombo: 0,
    pitchHistory: [],
    rawPitchQueue: [],
    lastPitch: null,
    lastLyricIndex: -2,
    lastJudgeAt: 0,
    result: null,
    debugPitch: null,
    debugTime: null,
    laneW: 0,
    laneH: 0
  };

  function applySettingsToUI() {
    el.sensSlider.value = state.settings.sens;
    el.sensValue.textContent = state.settings.sens.toFixed(3);
    el.offsetSlider.value = state.settings.offset;
    el.offsetValue.textContent = (state.settings.offset > 0 ? "+" : "") + state.settings.offset + "ms";
    el.volumeSlider.value = state.settings.volume;
    el.volumeValue.textContent = Math.round(state.settings.volume * 100) + "%";
    if (el.audio) el.audio.volume = state.settings.volume;
  }

  el.sensSlider.addEventListener("input", function () {
    state.settings.sens = clamp(parseFloat(el.sensSlider.value), 0.004, 0.05);
    el.sensValue.textContent = state.settings.sens.toFixed(3);
    saveSettings();
  });

  el.offsetSlider.addEventListener("input", function () {
    state.settings.offset = clamp(parseInt(el.offsetSlider.value, 10) || 0, -300, 300);
    el.offsetValue.textContent = (state.settings.offset > 0 ? "+" : "") + state.settings.offset + "ms";
    saveSettings();
  });

  el.volumeSlider.addEventListener("input", function () {
    state.settings.volume = clamp(parseFloat(el.volumeSlider.value), 0, 1);
    if (el.audio) el.audio.volume = state.settings.volume;
    el.volumeValue.textContent = Math.round(state.settings.volume * 100) + "%";
    saveSettings();
  });

  /* ============================================================
     曲データ / 画面
     ============================================================ */

  function normalizeChart(raw) {
    if (!Array.isArray(raw)) return [];
    var offset = numberOr(SONG.offset, 0);
    var track = SONG.chartTrack || null;
    var out = [];
    for (var i = 0; i < raw.length; i++) {
      var n = raw[i];
      if (!n || typeof n !== "object") continue;
      if (track && n.track && String(n.track) !== String(track)) continue;
      var t = Number(n.t);
      var d = Number(n.d);
      var midi = Number(n.midi != null ? n.midi : (n.pitch != null ? n.pitch : n.note));
      if (!isFinite(t) || !isFinite(d) || !isFinite(midi)) continue;
      out.push({
        t: Math.max(0, t + offset),
        d: Math.max(0.05, d),
        midi: clamp(Math.round(midi), 0, 127)
      });
    }
    out.sort(function (a, b) { return a.t - b.t; });
    return out;
  }

  function chartEndTime() {
    var last = state.chart.length ? state.chart[state.chart.length - 1] : null;
    var lastEnd = last ? last.t + last.d + 0.35 : 0;
    var base = numberOr(SONG.endTime, numberOr(SONG.duration, 25));
    return Math.min(numberOr(SONG.duration, 60), Math.max(base, lastEnd));
  }

  function refreshModeUI() {
    var ready = state.chart.length > 0;
    var mic = state.micReady;

    el.modePill.textContent = ready ? "採点モード" : "練習モード";
    el.modePill.classList.toggle("pill-mint", ready);
    el.chartStatus.textContent = ready ? "採点モード" : "練習モード";
    el.chartCard.classList.toggle("is-ok", ready);
    el.chartCard.classList.remove("is-ng");

    el.modeNotice.classList.toggle("is-ready", ready);
    el.modeNotice.textContent = ready
      ? "マイクを許可すると採点モードで歌えます。マイクなしでも音程の練習ができます。"
      : "いまは音程データ準備中のため、採点なしの練習モードです。マイクを許可すると、いまの声の高さがリアルタイムで表示されます。";

    el.laneGuide.textContent = ready
      ? ""
      : (mic ? "歌うと声の高さがここに表示されます" : "マイクを許可すると音程が見えます");
    el.laneGuide.hidden = ready;

    if (ready && mic) {
      el.startSub.textContent = "マイク入力OK・採点モード";
      el.btnStart.querySelector(".btn-main-label").textContent = "採点モードでうたう！";
    } else if (ready && !mic) {
      el.startSub.textContent = "マイクを許可すると採点できます";
      el.btnStart.querySelector(".btn-main-label").textContent = "うたう！（練習）";
    } else {
      el.startSub.textContent = mic ? "マイク入力OK・練習モード" : "マイクなしでも練習できます";
      el.btnStart.querySelector(".btn-main-label").textContent = "うたう！";
    }

    el.micPill.textContent = mic ? "マイク接続OK" : "マイク未接続";
    el.micPill.classList.toggle("pill-mint", mic);
    el.btnMic.disabled = mic;
    if (el.btnMicLabel) {
      el.btnMicLabel.textContent = mic ? "マイク接続済み" : "マイクを許可する";
    }

    if (el.timeTotal) {
      el.timeTotal.textContent = formatTime(chartEndTime());
    }
  }

  function showScreen(name) {
    state.screen = name;
    Object.keys(el.screens).forEach(function (key) {
      el.screens[key].classList.toggle("is-active", key === name);
    });
    if (name === "home" && el.screens.home) {
      el.screens.home.scrollTop = 0;
    }
    if (name === "result" && el.screens.result) {
      el.screens.result.scrollTop = 0;
    }
    if (name === "game") {
      requestAnimationFrame(resizeCanvas);
    }
  }

  function formatTime(seconds) {
    var s = Math.max(0, Math.floor(numberOr(seconds, 0)));
    return Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0");
  }

  /* ============================================================
     音程ユーティリティ
     ============================================================ */

  function midiToHz(midi) { return 440 * Math.pow(2, (midi - 69) / 12); }
  function hzToMidi(hz) { return 69 + 12 * Math.log2(hz / 440); }

  function noteName(midi) {
    var n = Math.round(midi);
    return NOTE_NAMES[((n % 12) + 12) % 12];
  }

  function noteLabel(midi) {
    var n = Math.round(midi);
    return noteName(n) + (Math.floor(n / 12) - 1);
  }

  // オクターブを無視して、対象の音との差を -600..600 セントで返す
  function centsToTarget(hz, targetMidi) {
    if (!hz || hz <= 0) return 9999;
    var raw = 1200 * Math.log2(hz / midiToHz(targetMidi));
    return ((raw + 600) % 1200 + 1200) % 1200 - 600;
  }

  function median(values) {
    var copy = values.slice().sort(function (a, b) { return a - b; });
    var mid = Math.floor(copy.length / 2);
    return copy.length % 2 ? copy[mid] : (copy[mid - 1] + copy[mid]) / 2;
  }

  /* ============================================================
     マイク / ピッチ検出
     ============================================================ */

  var audioCtx = null;
  var analyser = null;
  var micStream = null;
  var micSource = null;
  var timeBuf = null;

  function ensureAudioContext() {
    if (!audioCtx) {
      var Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) throw new Error("Web Audio API に対応していません");
      audioCtx = new Ctx();
      analyser = audioCtx.createAnalyser();
      analyser.fftSize = 2048;
      analyser.smoothingTimeConstant = 0.2;
      timeBuf = new Float32Array(analyser.fftSize);
    }
    if (audioCtx.state === "suspended") {
      audioCtx.resume().catch(function () {});
    }
    return audioCtx;
  }

  async function requestMic() {
    if (state.micReady) return true;
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      state.micError = "このブラウザではマイクを使えません。HTTPS接続で開いてください。";
      updateMicUI(false);
      return false;
    }
    try {
      ensureAudioContext();
      micStream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: false,
          autoGainControl: false,
          noiseSuppression: false
        },
        video: false
      });
      micSource = audioCtx.createMediaStreamSource(micStream);
      micSource.connect(analyser);
      state.micReady = true;
      state.micError = "";
      updateMicUI(true);
      if (el.settingsCard && el.settingsCard.open) startMicMonitor();
      return true;
    } catch (e) {
      state.micReady = false;
      state.micError = e && e.name === "NotAllowedError"
        ? "マイクが許可されませんでした。ブラウザの設定を確認してください。"
        : ("マイクを取得できませんでした: " + (e && e.message ? e.message : e));
      updateMicUI(false);
      return false;
    }
  }

  function updateMicUI(ok) {
    if (ok) {
      el.micStatus.textContent = "マイク接続OK";
      el.micCard.classList.add("is-ok");
      el.micCard.classList.remove("is-ng");
    } else {
      el.micStatus.textContent = state.micError || "マイク未接続";
      el.micCard.classList.remove("is-ok");
      el.micCard.classList.toggle("is-ng", !!state.micError);
    }
    refreshModeUI();
  }

  function downsample(input, fromRate, toRate) {
    if (fromRate <= toRate) return input;
    var ratio = fromRate / toRate;
    var length = Math.floor(input.length / ratio);
    var out = new Float32Array(length);
    for (var i = 0; i < length; i++) {
      var start = Math.floor(i * ratio);
      var end = Math.min(input.length, Math.floor((i + 1) * ratio));
      var sum = 0;
      var count = 0;
      for (var j = start; j < end; j++) { sum += input[j]; count++; }
      out[i] = count ? sum / count : 0;
    }
    return out;
  }

  // YIN法。モノフォニック向けの基本周波数検出。
  function yinPitch(samples, sampleRate) {
    var W = Math.min(1024, samples.length);
    if (W < 128) return null;
    var minF = 80;
    var maxF = 1100;
    var minLag = Math.max(2, Math.floor(sampleRate / maxF));
    var maxLag = Math.min(Math.floor(sampleRate / minF), Math.floor(W / 2));
    if (maxLag <= minLag) return null;

    // 差分関数は tau=1 から計算する。途中から計算すると累積平均正規化が
    // 最初の数ラグで大きく歪み、オクターブ下や大きな音程誤差の原因になる。
    var d = new Float32Array(maxLag + 1);
    for (var tau = 1; tau <= maxLag; tau++) {
      var sum = 0;
      var limit = W - tau;
      for (var i = 0; i < limit; i++) {
        var diff = samples[i] - samples[i + tau];
        sum += diff * diff;
      }
      d[tau] = sum;
    }

    var nd = new Float32Array(maxLag + 1);
    nd[0] = 1;
    var running = 0;
    for (var t = 1; t <= maxLag; t++) {
      running += d[t];
      nd[t] = d[t] * t / (running || 1);
    }

    var tauEst = -1;
    for (var k = minLag; k <= maxLag; k++) {
      if (nd[k] < 0.18) {
        while (k + 1 <= maxLag && nd[k + 1] < nd[k]) k++;
        tauEst = k;
        break;
      }
    }

    if (tauEst < 0) {
      var best = Infinity;
      for (var m = minLag; m <= maxLag; m++) {
        if (nd[m] < best) { best = nd[m]; tauEst = m; }
      }
      if (best > 0.34) return null;
    }

    var x1 = tauEst > 0 ? nd[tauEst - 1] : nd[tauEst];
    var x2 = nd[tauEst];
    var x3 = tauEst < maxLag ? nd[tauEst + 1] : nd[tauEst];
    var denom = 2 * (2 * x2 - x1 - x3);
    // 放物線補間。分子は (x3 - x1) で、符号を逆にすると数十セントずれる。
    var shift = denom ? (x3 - x1) / denom : 0;
    var tauFine = tauEst + shift;
    if (!isFinite(tauFine) || tauFine <= 0) return null;
    var hz = sampleRate / tauFine;
    if (hz < 60 || hz > 1300) return null;
    return { hz: hz, clarity: clamp(1 - x2, 0, 1) };
  }

  function detectPitch() {
    if (state.debugPitch && state.debugPitch > 0) {
      return { hz: state.debugPitch, midi: hzToMidi(state.debugPitch), rms: 0.08, clarity: 1 };
    }
    if (!analyser || !timeBuf) return null;
    analyser.getFloatTimeDomainData(timeBuf);

    var sum = 0;
    for (var i = 0; i < timeBuf.length; i++) sum += timeBuf[i] * timeBuf[i];
    var rms = Math.sqrt(sum / timeBuf.length);
    if (rms < state.settings.sens) {
      state.rawPitchQueue = [];
      return null;
    }

    var ds = downsample(timeBuf, audioCtx.sampleRate, 16000);
    var result = yinPitch(ds, 16000);
    if (!result) return null;

    var midi = hzToMidi(result.hz);
    state.rawPitchQueue.push(midi);
    if (state.rawPitchQueue.length > 3) state.rawPitchQueue.shift();
    var smoothMidi = state.rawPitchQueue.length >= 2 ? median(state.rawPitchQueue) : midi;

    return {
      hz: midiToHz(smoothMidi),
      rawHz: result.hz,
      midi: smoothMidi,
      rms: rms,
      clarity: result.clarity
    };
  }

  /* ============================================================
     マイクテスト（ホームの設定パネル）
     ============================================================ */

  function startMicMonitor() {
    if (state.monitorRaf) return;
    if (!state.micReady) {
      el.monitorNote.textContent = "未接続";
      el.monitorLevel.style.width = "0%";
      return;
    }
    var monitor = function () {
      if (!state.micReady || !el.settingsCard || !el.settingsCard.open || state.screen !== "home") {
        state.monitorRaf = 0;
        return;
      }
      var p = detectPitch();
      if (p) {
        el.monitorNote.textContent = noteLabel(p.midi);
        el.monitorLevel.style.width = clamp(p.rms / 0.12, 0, 1) * 100 + "%";
      } else {
        el.monitorNote.textContent = "--";
        el.monitorLevel.style.width = "0%";
      }
      state.monitorRaf = requestAnimationFrame(monitor);
    };
    state.monitorRaf = requestAnimationFrame(monitor);
  }

  function stopMicMonitor() {
    if (state.monitorRaf) cancelAnimationFrame(state.monitorRaf);
    state.monitorRaf = 0;
    el.monitorLevel.style.width = "0%";
    el.monitorNote.textContent = state.micReady ? "--" : "未接続";
  }

  if (el.settingsCard) {
    el.settingsCard.addEventListener("toggle", function () {
      if (el.settingsCard.open) startMicMonitor();
      else stopMicMonitor();
    });
  }

  /* ============================================================
     キャンバス
     ============================================================ */

  function resizeCanvas() {
    if (!el.canvas || !ctx || !el.lane) return;
    var rect = el.lane.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    var width = Math.round(rect.width * dpr);
    var height = Math.round(rect.height * dpr);
    if (el.canvas.width !== width || el.canvas.height !== height) {
      el.canvas.width = width;
      el.canvas.height = height;
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    state.laneW = rect.width;
    state.laneH = rect.height;
  }

  function midiToY(midi) {
    var h = state.laneH;
    var ratio = (clamp(midi, LANE_MIN_MIDI, LANE_MAX_MIDI) - LANE_MIN_MIDI) /
      (LANE_MAX_MIDI - LANE_MIN_MIDI);
    return h - 12 - ratio * Math.max(1, h - 24);
  }

  function laneTimeToX(sec, now) {
    var nowX = state.laneW * LANE_NOW_X;
    var pxPerSec = (state.laneW - nowX) / LANE_FUTURE_SEC;
    return nowX + (sec - now) * pxPerSec;
  }

  function roundRectPath(c, x, y, w, h, r) {
    r = Math.max(0, Math.min(r, w / 2, h / 2));
    c.beginPath();
    c.moveTo(x + r, y);
    c.arcTo(x + w, y, x + w, y + h, r);
    c.arcTo(x + w, y + h, x, y + h, r);
    c.arcTo(x, y + h, x, y, r);
    c.arcTo(x, y, x + w, y, r);
    c.closePath();
  }

  function drawLane(t, pitch) {
    if (!ctx || !state.laneW || !state.laneH) return;
    var w = state.laneW;
    var h = state.laneH;
    var nowX = w * LANE_NOW_X;
    var pxPerSec = (w - nowX) / LANE_FUTURE_SEC;

    ctx.clearRect(0, 0, w, h);

    var bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, "rgba(255,255,255,0.045)");
    bg.addColorStop(1, "rgba(255,255,255,0.008)");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // 縦グリッド（0.6秒 = 半小節）
    var firstBeat = Math.floor((t - 1.1) / 0.6) * 0.6;
    for (var bt = firstBeat; bt <= t + LANE_FUTURE_SEC + 0.2; bt += 0.6) {
      var bx = nowX + (bt - t) * pxPerSec;
      if (bx < -2 || bx > w + 2) continue;
      var isBar = Math.abs(bt / 1.2 - Math.round(bt / 1.2)) < 0.001;
      ctx.strokeStyle = isBar ? "rgba(255,255,255,0.11)" : "rgba(255,255,255,0.045)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(bx, 0);
      ctx.lineTo(bx, h);
      ctx.stroke();
    }

    // 横グリッド（2半音ごと）
    ctx.font = "800 8px -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif";
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    for (var m = LANE_MIN_MIDI; m <= LANE_MAX_MIDI; m += 2) {
      var y = midiToY(m);
      var isOctave = m % 12 === 0;
      ctx.strokeStyle = isOctave ? "rgba(255,255,255,0.1)" : "rgba(255,255,255,0.035)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
      if (isOctave) {
        ctx.fillStyle = "rgba(255,255,255,0.28)";
        ctx.fillText(noteLabel(m), 7, y - 6);
      }
    }

    // ノーツ
    if (state.chart.length) {
      for (var i = 0; i < state.chart.length; i++) {
        var note = state.chart[i];
        var x1 = laneTimeToX(note.t, t);
        var x2 = laneTimeToX(note.t + note.d, t);
        if (x2 < -24 || x1 > w + 24) continue;

        var ny = midiToY(note.midi);
        var nh = 13;
        var result = state.noteResults[i];
        var active = i === state.currentNoteIndex;
        var isPast = note.t + note.d < t;

        ctx.save();
        if (active) {
          ctx.shadowColor = "rgba(255,194,71,0.75)";
          ctx.shadowBlur = 16;
        }

        if (result && isPast) {
          if (result.grade === "perfect") ctx.fillStyle = "#ffd166";
          else if (result.grade === "great") ctx.fillStyle = "#8ff7e8";
          else if (result.grade === "good") ctx.fillStyle = "#a9c4ff";
          else ctx.fillStyle = "rgba(255,255,255,0.14)";
        } else if (isPast) {
          ctx.fillStyle = "rgba(255,255,255,0.16)";
        } else {
          var grad = ctx.createLinearGradient(Math.min(x1, w), 0, Math.max(x2, 0), 0);
          grad.addColorStop(0, "rgba(255,194,71,0.92)");
          grad.addColorStop(0.55, "rgba(255,122,61,0.9)");
          grad.addColorStop(1, "rgba(255,79,126,0.92)");
          ctx.fillStyle = grad;
        }

        roundRectPath(ctx, x1, ny - nh / 2, Math.max(5, x2 - x1), nh, 6);
        ctx.fill();

        if (active) {
          ctx.strokeStyle = "rgba(255,255,255,0.92)";
          ctx.lineWidth = 1.6;
          ctx.stroke();
        } else if (!isPast) {
          ctx.strokeStyle = "rgba(255,255,255,0.22)";
          ctx.lineWidth = 1;
          ctx.stroke();
        }

        if (x2 - x1 > 26) {
          ctx.shadowBlur = 0;
          ctx.fillStyle = isPast ? "rgba(28,15,46,0.58)" : "rgba(28,15,46,0.72)";
          ctx.font = "900 8px -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif";
          ctx.textAlign = "center";
          ctx.fillText(noteName(note.midi), (x1 + x2) / 2, ny + 0.5);
        }
        ctx.restore();
      }
    }

    // ピッチの軌跡
    var points = state.pitchHistory.filter(function (p) {
      return p.t >= t - 1.15 && p.t <= t + 0.1;
    });
    if (points.length > 1) {
      ctx.save();
      ctx.strokeStyle = "rgba(143,247,232,0.9)";
      ctx.lineWidth = 2.4;
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.shadowColor = "rgba(45,212,191,0.62)";
      ctx.shadowBlur = 8;
      var drawing = false;
      for (var p = 0; p < points.length; p++) {
        var px = laneTimeToX(points[p].t, t);
        var py = midiToY(points[p].midi);
        if (!drawing || (p > 0 && points[p].t - points[p - 1].t > 0.22)) {
          ctx.moveTo(px, py);
          drawing = true;
        } else {
          ctx.lineTo(px, py);
        }
      }
      ctx.stroke();
      ctx.restore();
    }

    // 現在のピッチ
    if (pitch && isFinite(pitch.midi)) {
      var dotX = laneTimeToX(t, t);
      var dotY = midiToY(pitch.midi);
      ctx.save();
      ctx.shadowColor = "rgba(143,247,232,0.9)";
      ctx.shadowBlur = 14;
      ctx.fillStyle = "#d9fffb";
      ctx.beginPath();
      ctx.arc(dotX, dotY, 5.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.strokeStyle = "rgba(45,212,191,0.9)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(dotX, dotY, 7.6, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // 現在線の強調（CSSの線と重なる）
    var pulse = 0.24 + Math.sin(t * Math.PI * 2) * 0.05;
    ctx.fillStyle = "rgba(255,194,71," + pulse + ")";
    ctx.fillRect(nowX - 1, 0, 2, h);
  }

  /* ============================================================
     歌詞 / HUD / ピッチ表示
     ============================================================ */

  function updateLyrics(t) {
    var lines = SONG.lyrics || [];
    var current = null;
    var currentIndex = -1;
    var next = null;

    for (var i = 0; i < lines.length; i++) {
      var line = lines[i];
      var nextLine = lines[i + 1];
      // 次の行が始まったら前の行を引きずらない。最終行だけ余韻を残す。
      var effectiveEnd = nextLine ? Math.min(line.end, nextLine.t - 0.01) : line.end;
      var grace = nextLine ? 0 : 0.3;
      if (t >= line.t - 0.08 && t <= effectiveEnd + grace) {
        current = line;
        currentIndex = i;
        break;
      }
      if (t < line.t - 0.08) {
        next = line;
        currentIndex = i;
        break;
      }
    }

    var prev = null;
    if (current) {
      prev = currentIndex > 0 ? lines[currentIndex - 1] : null;
      next = currentIndex + 1 < lines.length ? lines[currentIndex + 1] : null;
    } else if (currentIndex > 0) {
      prev = lines[currentIndex - 1];
    } else if (!next && lines.length) {
      prev = lines[lines.length - 1];
    }

    el.lyricPrev.textContent = prev ? prev.text : "";
    el.lyricNext.textContent = next ? (current ? next.text : "次: " + next.text) : "";

    var currentText = current ? current.text : "♪";
    if (currentText !== state.lastLyricText) {
      state.lastLyricText = currentText;
      el.lyricCurrent.textContent = currentText;
      el.lyricCurrent.classList.remove("is-pop");
      void el.lyricCurrent.offsetWidth;
      el.lyricCurrent.classList.add("is-pop");
    }

    var pct = current ? clamp((t - current.t) / Math.max(0.01, current.end - current.t), 0, 1) * 100 : 0;
    el.lyricProgress.style.width = pct + "%";
  }

  function noteWindow(index) {
    var note = state.chart[index];
    var prev = state.chart[index - 1];
    var next = state.chart[index + 1];
    var start = note.t - 0.12;
    if (prev) start = Math.max(start, (prev.t + note.t) / 2);
    var end = note.t + note.d + 0.08;
    if (next) end = Math.min(end, (note.t + next.t) / 2);
    if (end < start + 0.04) end = start + 0.04;
    return { start: start, end: end };
  }

  function getTargetNote(t) {
    if (!state.scoring || !state.chart.length) return null;
    var i = state.currentNoteIndex;
    if (i < 0 || i >= state.chart.length) return null;
    var note = state.chart[i];
    var win = noteWindow(i);
    if (t >= win.start && t <= win.end + 0.02) return note;
    return null;
  }

  function updatePitchPanel(pitch, t) {
    var target = getTargetNote(t);

    if (!pitch) {
      el.pitchNote.textContent = "--";
      el.pitchOct.textContent = "";
      el.pitchNote.className = "pitch-note-name";
      el.pitchNeedle.style.left = "50%";
      el.pitchNeedle.style.opacity = "0.28";
      el.pitchCaption.textContent = "声を出してね";
      el.pitchTarget.textContent = target ? noteLabel(target.midi) : (state.chartReady ? "待機" : "自由");
      return;
    }

    var rounded = Math.round(pitch.midi);
    el.pitchNote.textContent = noteName(rounded);
    el.pitchOct.textContent = Math.floor(rounded / 12) - 1;

    var cents;
    var targetMidi;
    if (target) {
      cents = centsToTarget(pitch.hz, target.midi);
      targetMidi = target.midi;
    } else {
      targetMidi = rounded;
      cents = centsToTarget(pitch.hz, targetMidi);
    }

    var abs = Math.abs(cents);
    var needlePct = clamp(50 + cents, 0, 100);
    el.pitchNeedle.style.left = needlePct + "%";
    el.pitchNeedle.style.opacity = "1";

    var cls = "pitch-note-name";
    if (abs <= 20) cls += " is-good";
    else if (cents > 0) cls += " is-high";
    else cls += " is-low";
    el.pitchNote.className = cls;

    if (abs <= 20) {
      el.pitchCaption.textContent = target ? "ドンピシャ！" : "いい感じ！";
    } else if (cents > 0) {
      el.pitchCaption.textContent = "少し高いよ";
    } else {
      el.pitchCaption.textContent = "少し低いよ";
    }

    el.pitchTarget.textContent = target ? noteLabel(targetMidi) : (state.chartReady ? "待機" : "自由");
  }

  function updateHud() {
    if (!state.scoring) {
      el.hudScore.textContent = "練習";
      el.hudAcc.textContent = "--";
      el.hudCombo.textContent = "--";
      return;
    }
    var total = Math.max(1, state.chart.length);
    var liveScore = Math.round(state.points / (total * 100) * SCORE_MAX);
    el.hudScore.textContent = liveScore.toLocaleString();
    el.hudAcc.textContent = state.judged
      ? Math.round(state.points / (state.judged * 100) * 100) + "%"
      : "--";
    el.hudCombo.textContent = state.combo;
    el.hudScore.classList.toggle("is-perfect", state.judged > 0 && state.miss === 0 && state.judged >= Math.min(8, total));
    el.hudAcc.classList.toggle("is-perfect", state.judged > 0 && state.miss === 0);
    el.hudAcc.classList.toggle("is-miss", state.miss > 0);
  }

  function updateProgress(t) {
    var total = chartEndTime();
    el.progressFill.style.width = clamp(t / total, 0, 1) * 100 + "%";
    el.timeNow.textContent = formatTime(t);
  }

  /* ============================================================
     判定
     ============================================================ */

  function finalizeNote(index, silent) {
    var note = state.chart[index];
    if (!note) return;
    var best = Infinity;
    for (var i = 0; i < state.samples.length; i++) {
      if (state.samples[i].abs < best) best = state.samples[i].abs;
    }
    state.samples = [];

    var grade = "miss";
    if (best <= 20) grade = "perfect";
    else if (best <= 45) grade = "great";
    else if (best <= 80) grade = "good";

    var info = GRADE_INFO[grade];
    state.noteResults[index] = { grade: grade, cents: isFinite(best) ? best : null, points: info.points };
    state.judged++;
    state.points += info.points;
    state[grade]++;

    if (grade === "miss") {
      state.combo = 0;
    } else {
      state.combo++;
      if (state.combo > state.maxCombo) state.maxCombo = state.combo;
    }

    if (!silent) showJudge(grade, best);
    updateHud();
  }

  function updateJudging(t, pitch) {
    if (!state.scoring) return;
    while (state.currentNoteIndex < state.chart.length) {
      var i = state.currentNoteIndex;
      var note = state.chart[i];
      var win = noteWindow(i);

      if (t < win.start) break;

      if (t <= win.end) {
        if (pitch && isFinite(pitch.hz)) {
          var cents = centsToTarget(pitch.hz, note.midi);
          if (Math.abs(cents) <= 180) {
            state.samples.push({ cents: cents, abs: Math.abs(cents) });
          }
        }
        break;
      }

      finalizeNote(i, false);
      state.currentNoteIndex++;
    }
  }

  function showJudge(grade, cents) {
    var now = performance.now();
    if (now - state.lastJudgeAt < 90) return;
    state.lastJudgeAt = now;
    var info = GRADE_INFO[grade] || GRADE_INFO.miss;
    var text = info.label;
    if (grade !== "miss" && isFinite(cents)) text += "  " + Math.round(cents) + "¢";
    el.judgeFlash.textContent = text;
    el.judgeFlash.className = "judge-flash";
    void el.judgeFlash.offsetWidth;
    el.judgeFlash.className = "judge-flash is-on " + info.className;
    clearTimeout(showJudge.timer);
    showJudge.timer = setTimeout(function () {
      el.judgeFlash.className = "judge-flash";
    }, 620);
  }

  /* ============================================================
     ゲーム進行
     ============================================================ */

  function getCurrentTime() {
    if (state.debugTime != null) return state.debugTime;
    if (el.audio && state.audioReady && !state.audioFailed && isFinite(el.audio.currentTime)) {
      return el.audio.currentTime + state.settings.offset / 1000;
    }
    return (performance.now() - state.startedAt) / 1000 + state.settings.offset / 1000;
  }

  function resetRun() {
    state.currentNoteIndex = 0;
    state.noteResults = [];
    state.samples = [];
    state.points = 0;
    state.judged = 0;
    state.perfect = 0;
    state.great = 0;
    state.good = 0;
    state.miss = 0;
    state.combo = 0;
    state.maxCombo = 0;
    state.pitchHistory = [];
    state.rawPitchQueue = [];
    state.lastPitch = null;
    state.lastLyricText = null;
    state.lastJudgeAt = 0;
    state.result = null;
    if (el.judgeFlash) el.judgeFlash.className = "judge-flash";
  }

  function startGame() {
    if (!SONG) return;
    clearTimeout(state.fadeTimer);
    stopMicMonitor();

    state.chart = normalizeChart(SONG.notes);
    state.chartReady = state.chart.length > 0;
    state.scoring = state.chartReady && (state.micReady || state.debugPitch != null);
    state.demo = false;
    resetRun();

    state.running = true;
    state.paused = false;
    state.startedAt = performance.now();
    state.audioFailed = false;

    el.audio.pause();
    el.audio.volume = state.settings.volume;
    try { el.audio.currentTime = 0; } catch (e) {}

    showScreen("game");
    el.stageMode.textContent = state.scoring ? "採点" : "練習";
    el.stageMode.classList.toggle("is-scoring", state.scoring);
    el.hudScore.textContent = state.scoring ? "0" : "練習";
    el.hudAcc.textContent = "--";
    el.hudCombo.textContent = state.scoring ? "0" : "--";
    el.hudScore.className = "";
    el.hudAcc.className = "";
    el.pauseOverlay.hidden = true;
    el.laneGuide.hidden = state.chartReady;
    el.laneGuide.textContent = state.chartReady
      ? ""
      : (state.micReady ? "歌うと声の高さがここに表示されます" : "マイクを許可すると音程が見えます");

    updateLyrics(0);
    updatePitchPanel(null, 0);
    updateProgress(0);
    resizeCanvas();
    drawLane(0, null);

    var playPromise = el.audio.play();
    if (playPromise && playPromise.catch) {
      playPromise.catch(function () {
        state.audioFailed = true;
      });
    }

    cancelAnimationFrame(state.raf);
    state.raf = requestAnimationFrame(loop);
  }

  function loop() {
    if (!state.running || state.paused) return;
    var t = getCurrentTime();
    var pitch = detectPitch();
    state.lastPitch = pitch;

    if (pitch && isFinite(pitch.midi)) {
      state.pitchHistory.push({ t: t, midi: pitch.midi });
      if (state.pitchHistory.length > 600) state.pitchHistory.shift();
      while (state.pitchHistory.length && state.pitchHistory[0].t < t - 8) {
        state.pitchHistory.shift();
      }
    }

    updateLyrics(t);
    if (state.scoring) updateJudging(t, pitch);
    updateHud();
    updatePitchPanel(pitch, t);
    updateProgress(t);
    drawLane(t, pitch);

    if (t >= chartEndTime()) {
      endGame();
      return;
    }

    state.raf = requestAnimationFrame(loop);
  }

  function pauseGame() {
    if (!state.running || state.paused) return;
    state.paused = true;
    state.pauseStartedAt = performance.now();
    el.audio.pause();
    cancelAnimationFrame(state.raf);
    state.raf = 0;
    stopMicMonitor();
    el.pauseOverlay.hidden = false;
  }

  function resumeGame() {
    if (!state.running || !state.paused) return;
    var pausedFor = performance.now() - state.pauseStartedAt;
    state.startedAt += pausedFor;
    state.paused = false;
    el.pauseOverlay.hidden = true;
    var playPromise = el.audio.play();
    if (playPromise && playPromise.catch) playPromise.catch(function () {});
    cancelAnimationFrame(state.raf);
    state.raf = requestAnimationFrame(loop);
  }

  function fadeOutAndPause() {
    if (!el.audio) return;
    var startVolume = state.settings.volume;
    var started = performance.now();
    clearTimeout(state.fadeTimer);
    var fade = function () {
      var k = clamp((performance.now() - started) / 320, 0, 1);
      el.audio.volume = startVolume * (1 - k);
      if (k < 1) {
        state.fadeTimer = setTimeout(fade, 28);
      } else {
        el.audio.pause();
        el.audio.volume = startVolume;
      }
    };
    fade();
  }

  function goHome() {
    state.running = false;
    state.paused = false;
    state.scoring = false;
    cancelAnimationFrame(state.raf);
    state.raf = 0;
    clearTimeout(state.fadeTimer);
    el.audio.pause();
    try { el.audio.currentTime = 0; } catch (e) {}
    el.audio.volume = state.settings.volume;
    el.pauseOverlay.hidden = true;
    stopMicMonitor();
    showScreen("home");
    refreshModeUI();
  }

  function endGame() {
    if (!state.running) return;
    var elapsed = getCurrentTime();
    state.running = false;
    state.paused = false;
    cancelAnimationFrame(state.raf);
    state.raf = 0;
    stopMicMonitor();
    fadeOutAndPause();

    if (state.scoring) {
      while (state.currentNoteIndex < state.chart.length) {
        finalizeNote(state.currentNoteIndex, true);
        state.currentNoteIndex++;
      }
    }

    var result = buildResult(elapsed);
    state.result = result;
    renderResult(result);
    showScreen("result");

    if (state.scoring) {
      saveHistory({
        score: result.score,
        accuracy: Math.round(result.acc),
        rank: result.rank,
        clear: result.acc >= 50,
        type: "カラオケ",
        name: SONG.title
      });
    }

    drawShareCard(result);
  }

  /* ============================================================
     リザルト
     ============================================================ */

  function rankFor(acc) {
    if (acc >= 95) return "SS";
    if (acc >= 85) return "S";
    if (acc >= 70) return "A";
    if (acc >= 50) return "B";
    return "C";
  }

  function rankTitle(rank) {
    if (rank === "SS") return "神ボルケー！";
    if (rank === "S") return "最高！";
    if (rank === "A") return "いい感じ！";
    if (rank === "B") return "あと少し！";
    return "次はもっと！";
  }

  function rankNote(rank, result) {
    if (result.miss >= Math.ceil(result.total * 0.6)) {
      return "マイクの音量とイヤホンをチェックすると、もっと歌いやすくなります。";
    }
    if (rank === "SS") return "歌詞も音程も完璧！ミリカラの頂点です。";
    if (rank === "S") return "すばらしい！あと少しでSS。";
    if (rank === "A") return "安定して歌えています。次はSを目指そう。";
    if (rank === "B") return "半分クリア！音程をよく聴いてみよう。";
    return "まずは練習モードで音程をつかもう。";
  }

  function buildResult(elapsed) {
    var total = state.chart.length;
    var acc = state.scoring && total
      ? state.points / (total * 100) * 100
      : null;
    var score = acc == null
      ? null
      : Math.round(state.points / (total * 100) * SCORE_MAX);
    var rank = acc == null ? null : rankFor(acc);

    return {
      scoring: state.scoring,
      score: score,
      acc: acc,
      rank: rank,
      total: total,
      perfect: state.perfect,
      great: state.great,
      good: state.good,
      miss: state.miss,
      maxCombo: state.maxCombo,
      duration: Math.max(0, elapsed),
      micReady: state.micReady,
      demo: state.demo
    };
  }

  function renderResult(result) {
    var scoring = result.scoring;
    el.resultEyebrow.innerHTML = '<span class="eyebrow-dot"></span> ' + (scoring ? "RESULT" : "PRACTICE");
    el.resultTitle.textContent = scoring ? rankTitle(result.rank) : "練習おつかれさま！";
    el.rankMedal.classList.toggle("is-hidden", !scoring);
    el.rankLetter.textContent = scoring ? result.rank : "S";
    el.resultScoreWrap.classList.toggle("is-practice", !scoring);
    el.resultScore.textContent = scoring ? result.score.toLocaleString() : "PRACTICE";

    var labels = el.resultStats.querySelectorAll("span");
    var values = el.resultStats.querySelectorAll("strong");
    if (scoring) {
      labels[0].textContent = "ACCURACY";
      labels[1].textContent = "MAX COMBO";
      labels[2].textContent = "PERFECT";
      labels[3].textContent = "MISS";
      values[0].textContent = Math.round(result.acc) + "%";
      values[1].textContent = result.maxCombo;
      values[2].textContent = result.perfect;
      values[3].textContent = result.miss;
      el.resultNote.textContent = rankNote(result.rank, result);
      el.btnRetry.textContent = "もう一度";
    } else {
      labels[0].textContent = "MODE";
      labels[1].textContent = "MIC";
      labels[2].textContent = "TIME";
      labels[3].textContent = "SCORE";
      values[0].textContent = "練習";
      values[1].textContent = result.micReady ? "OK" : "なし";
      values[2].textContent = formatTime(result.duration);
      values[3].textContent = "--";
      el.resultNote.textContent = result.total > 0
        ? "マイクを許可すると採点モードで歌えます。音程の練習おつかれさま！"
        : "音程データが入ると採点モードが解禁されます。いまの音程をしっかり確認しておこう！";
      el.btnRetry.textContent = "もう一度練習";
    }
  }

  function saveHistory(data) {
    try {
      var h = JSON.parse(localStorage.getItem(HISTORY_KEY) || "[]");
      if (!Array.isArray(h)) h = [];
      var entry = { game: GAME_NAME, date: new Date().toISOString() };
      for (var k in data) {
        if (Object.prototype.hasOwnProperty.call(data, k)) entry[k] = data[k];
      }
      h.unshift(entry);
      if (h.length > HISTORY_MAX) h = h.slice(0, HISTORY_MAX);
      localStorage.setItem(HISTORY_KEY, JSON.stringify(h));
    } catch (e) {}

    if (typeof window.recordGameClear === "function") {
      try { window.recordGameClear(GAME_ID, data.score || 0); } catch (e) {}
    }
  }

  /* ============================================================
     シェア画像
     ============================================================ */

  function canvasText(c, text, x, y, font, color, align) {
    c.font = font;
    c.fillStyle = color;
    c.textAlign = align || "center";
    c.textBaseline = "middle";
    c.fillText(text, x, y);
  }

  function drawShareCard(result) {
    var canvas = el.shareCanvas;
    if (!canvas || !result) return;
    var c = canvas.getContext("2d");
    var W = canvas.width;
    var H = canvas.height;

    var bg = c.createLinearGradient(0, 0, W, H);
    bg.addColorStop(0, "#1c0f2e");
    bg.addColorStop(0.52, "#35123f");
    bg.addColorStop(1, "#6b1b42");
    c.fillStyle = bg;
    c.fillRect(0, 0, W, H);

    var glow1 = c.createRadialGradient(140, 180, 0, 140, 180, 520);
    glow1.addColorStop(0, "rgba(255,194,71,0.42)");
    glow1.addColorStop(1, "rgba(255,194,71,0)");
    c.fillStyle = glow1;
    c.fillRect(0, 0, W, H);

    var glow2 = c.createRadialGradient(940, 1060, 0, 940, 1060, 470);
    glow2.addColorStop(0, "rgba(255,79,126,0.4)");
    glow2.addColorStop(1, "rgba(255,79,126,0)");
    c.fillStyle = glow2;
    c.fillRect(0, 0, W, H);

    c.save();
    c.globalAlpha = 0.14;
    c.strokeStyle = "#ffffff";
    c.lineWidth = 2;
    for (var r = 150; r <= 520; r += 74) {
      c.beginPath();
      c.arc(540, 300, r, 0, Math.PI * 2);
      c.stroke();
    }
    c.restore();

    canvasText(c, "MILLI KARAOKE", 540, 110, "800 22px 'Segoe UI', Arial, sans-serif", "rgba(255,255,255,0.55)");

    var titleGrad = c.createLinearGradient(270, 0, 810, 0);
    titleGrad.addColorStop(0, "#ffe7b0");
    titleGrad.addColorStop(0.55, "#ffb03d");
    titleGrad.addColorStop(1, "#ff4f7e");
    canvasText(c, "ミリカラ！", 540, 206, "900 94px 'Hiragino Sans','Yu Gothic','Noto Sans JP',sans-serif", titleGrad);

    canvasText(c, "ボルケーの！ / 音ノ瀬らこ", 540, 286, "700 30px 'Hiragino Sans','Yu Gothic','Noto Sans JP',sans-serif", "rgba(255,255,255,0.7)");

    roundRectPath(c, 90, 344, 900, 620, 38);
    c.fillStyle = "rgba(255,255,255,0.075)";
    c.fill();
    c.strokeStyle = "rgba(255,255,255,0.16)";
    c.lineWidth = 2;
    c.stroke();

    if (result.scoring) {
      canvasText(c, "RANK " + result.rank, 540, 430, "900 34px 'Segoe UI', Arial, sans-serif", "#ffd166");

      var scoreText = result.score.toLocaleString();
      canvasText(c, scoreText, 540, 566, "900 132px 'Segoe UI', Arial, sans-serif", "#ffffff");
      canvasText(c, "点", 540, 654, "800 30px 'Hiragino Sans','Yu Gothic',sans-serif", "rgba(255,255,255,0.56)");

      canvasText(c, "ACCURACY  " + Math.round(result.acc) + "%", 540, 738, "800 30px 'Hiragino Sans','Yu Gothic',sans-serif", "rgba(255,255,255,0.86)");
      canvasText(c, "MAX COMBO  " + result.maxCombo, 540, 786, "700 26px 'Hiragino Sans','Yu Gothic',sans-serif", "rgba(255,255,255,0.6)");
      canvasText(
        c,
        "PERFECT " + result.perfect + "   GREAT " + result.great + "   GOOD " + result.good + "   MISS " + result.miss,
        540,
        854,
        "700 23px 'Hiragino Sans','Yu Gothic',sans-serif",
        "rgba(255,255,255,0.55)"
      );
      canvasText(c, rankTitle(result.rank), 540, 912, "900 28px 'Hiragino Sans','Yu Gothic',sans-serif", "#ffd166");
    } else {
      canvasText(c, "PRACTICE", 540, 500, "900 92px 'Segoe UI', Arial, sans-serif", "#ffd166");
      canvasText(c, "練習モードで歌唱", 540, 590, "800 36px 'Hiragino Sans','Yu Gothic',sans-serif", "rgba(255,255,255,0.88)");
      canvasText(c, "マイクを許可すると採点モードで歌えます", 540, 660, "700 26px 'Hiragino Sans','Yu Gothic',sans-serif", "rgba(255,255,255,0.58)");
      canvasText(c, "音程の練習おつかれさま！", 540, 730, "800 28px 'Hiragino Sans','Yu Gothic',sans-serif", "rgba(255,255,255,0.76)");
    }

    canvasText(c, "https://milli-games.pages.dev/games/milikara.html", 540, 1084, "700 24px 'Segoe UI', Arial, sans-serif", "rgba(255,255,255,0.56)");
    canvasText(c, "Milli Games", 540, 1160, "900 40px 'Segoe UI', Arial, sans-serif", "rgba(255,255,255,0.9)");
    canvasText(c, "音ノ瀬らこ「ボルケーの！」", 540, 1214, "600 23px 'Hiragino Sans','Yu Gothic',sans-serif", "rgba(255,255,255,0.45)");
    canvasText(c, "非公式ファンポータル", 540, 1250, "600 20px 'Hiragino Sans','Yu Gothic',sans-serif", "rgba(255,255,255,0.3)");

    c.save();
    c.globalAlpha = 0.18;
    canvasText(c, "♪", 120, 800, "900 120px 'Segoe UI', Arial, sans-serif", "#ffffff");
    canvasText(c, "♫", 958, 640, "900 150px 'Segoe UI', Arial, sans-serif", "#ffffff");
    c.restore();
  }

  function canvasToBlob(canvas) {
    return new Promise(function (resolve, reject) {
      if (canvas.toBlob) {
        canvas.toBlob(function (blob) {
          if (blob) resolve(blob);
          else reject(new Error("画像を作成できませんでした"));
        }, "image/png");
        return;
      }
      try {
        var data = canvas.toDataURL("image/png");
        var bin = atob(data.split(",")[1]);
        var arr = new Uint8Array(bin.length);
        for (var i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
        resolve(new Blob([arr], { type: "image/png" }));
      } catch (e) {
        reject(e);
      }
    });
  }

  function downloadShare() {
    if (!state.result) return;
    if (!el.shareCanvas.width) drawShareCard(state.result);
    canvasToBlob(el.shareCanvas).then(function (blob) {
      var url = URL.createObjectURL(blob);
      var a = document.createElement("a");
      a.href = url;
      a.download = "milikara-result.png";
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(function () { URL.revokeObjectURL(url); }, 1500);
    }).catch(function () {});
  }

  async function shareResult() {
    if (!state.result) return;
    try {
      if (!el.shareCanvas.width) drawShareCard(state.result);
      var blob = await canvasToBlob(el.shareCanvas);
      var file = new File([blob], "milikara-result.png", { type: "image/png" });
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({
          files: [file],
          title: "ミリカラ！",
          text: shareText()
        });
        return;
      }
    } catch (e) {
      if (e && e.name === "AbortError") return;
    }
    downloadShare();
  }

  function shareText() {
    var result = state.result;
    if (!result) return "ミリカラ！で「ボルケーの！」を歌おう！\n" + SHARE_URL;
    if (result.scoring) {
      return "ミリカラ！で「ボルケーの！」を歌いました！\nSCORE " + result.score.toLocaleString() +
        " / RANK " + result.rank + " / ACC " + Math.round(result.acc) + "%\n#ミリカラ #MilliGames\n" + SHARE_URL;
    }
    return "ミリカラ！で「ボルケーの！」を練習中！\n#ミリカラ #MilliGames\n" + SHARE_URL;
  }

  function postX() {
    var text = shareText();
    window.open("https://twitter.com/intent/tweet?text=" + encodeURIComponent(text), "_blank", "noopener");
  }

  /* ============================================================
     イベント
     ============================================================ */

  el.btnStart.addEventListener("click", startGame);
  el.btnMic.addEventListener("click", requestMic);
  el.btnQuit.addEventListener("click", goHome);
  el.btnPause.addEventListener("click", pauseGame);
  el.btnResume.addEventListener("click", resumeGame);
  el.btnPauseQuit.addEventListener("click", goHome);
  el.btnRetry.addEventListener("click", startGame);
  el.btnHome.addEventListener("click", goHome);
  el.btnSave.addEventListener("click", downloadShare);
  el.btnShare.addEventListener("click", shareResult);
  el.btnX.addEventListener("click", postX);

  el.audio.addEventListener("loadedmetadata", function () {
    state.audioReady = true;
    el.timeTotal.textContent = formatTime(chartEndTime());
  });
  el.audio.addEventListener("canplay", function () {
    state.audioReady = true;
  });
  el.audio.addEventListener("error", function () {
    state.audioFailed = true;
  });
  el.audio.addEventListener("ended", function () {
    if (state.running) endGame();
  });

  document.addEventListener("visibilitychange", function () {
    if (document.hidden && state.running && !state.paused) pauseGame();
  });

  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape" && state.screen === "game") {
      if (state.paused) resumeGame();
      else pauseGame();
      return;
    }
    if (e.key === " " && state.screen === "home") {
      var tag = e.target && e.target.tagName ? e.target.tagName.toLowerCase() : "";
      if (tag !== "input" && tag !== "button" && tag !== "select" && tag !== "textarea") {
        e.preventDefault();
        startGame();
      }
    }
  });

  window.addEventListener("resize", resizeCanvas);
  if (window.ResizeObserver && el.lane) {
    new ResizeObserver(function () { resizeCanvas(); }).observe(el.lane);
  }

  window.addEventListener("beforeunload", function () {
    if (micStream) {
      micStream.getTracks().forEach(function (track) { track.stop(); });
    }
  });

  /* ============================================================
     初期化
     ============================================================ */

  state.chart = normalizeChart(SONG.notes);
  state.chartReady = state.chart.length > 0;
  applySettingsToUI();
  refreshModeUI();
  showScreen("home");
  updateLyrics(0);
  updatePitchPanel(null, 0);
  updateProgress(0);
  resizeCanvas();

  function hideLoading() {
    if (el.loading) el.loading.classList.add("is-hidden");
  }
  // Firebase等の外部スクリプトが遅い/読めない場合でも、ローディングで
  // 画面が塞がれたままにならないよう、DOM構築後は必ず一定時間で消す。
  setTimeout(hideLoading, 320);
  window.addEventListener("load", function () { setTimeout(hideLoading, 80); }, { once: true });

  /* ============================================================
     デバッグ（ローカル検証用）
     ============================================================ */

  function debugTick(t, hz) {
    state.running = true;
    state.scoring = state.chart.length > 0;
    state.debugPitch = hz > 0 ? hz : null;
    var p = hz > 0 ? { hz: hz, midi: hzToMidi(hz) } : null;
    state.lastPitch = p;
    updateLyrics(t);
    if (state.scoring) updateJudging(t, p);
    updateHud();
    updatePitchPanel(p, t);
    updateProgress(t);
    drawLane(t, p);
  }

  window.__milikara = {
    song: SONG,
    state: state,
    els: el,
    start: startGame,
    pause: pauseGame,
    resume: resumeGame,
    end: endGame,
    home: goHome,
    setChart: function (notes) {
      SONG.notes = Array.isArray(notes) ? notes : [];
      state.chart = normalizeChart(SONG.notes);
      state.chartReady = state.chart.length > 0;
      refreshModeUI();
      return state.chart;
    },
    setPitch: function (hz) {
      state.debugPitch = (hz && hz > 0) ? hz : null;
    },
    setTime: function (t) {
      state.debugTime = (t == null ? null : Number(t));
    },
    tick: debugTick,
    snapshot: function () {
      return {
        screen: state.screen,
        running: state.running,
        paused: state.paused,
        scoring: state.scoring,
        chartLength: state.chart.length,
        currentNoteIndex: state.currentNoteIndex,
        points: state.points,
        judged: state.judged,
        perfect: state.perfect,
        great: state.great,
        good: state.good,
        miss: state.miss,
        combo: state.combo,
        maxCombo: state.maxCombo,
        result: state.result,
        micReady: state.micReady
      };
    },
    detectPitch: detectPitch,
    yinPitch: yinPitch,
    centsToTarget: centsToTarget,
    noteLabel: noteLabel,
    midiToHz: midiToHz,
    hzToMidi: hzToMidi,
    refreshModeUI: refreshModeUI
  };
})();
