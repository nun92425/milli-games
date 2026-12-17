#!/usr/bin/env node
/**
 * tools/noteflight2pitch.js
 * Noteflight書き出しMIDIをミリカラ！のnotes配列（JSON）に変換する
 *
 * 使い方:
 *   npm install midi-file-parser  # 1回だけ
 *   node tools/noteflight2pitch.js games/milikara/volkeno_melody.mid --bpm 100
 *   → [{ t, d, midi }, ...] を標準出力へ（--out file.json で保存）
 *
 * 「ボルケーの！」のNoteflight MIDIは、テンポメタが30→120 BPMだが、
 * 音符グリッドは100 BPM（16分音符=0.15秒）で公式インストと一致する。
 * Note Offが音符長の90%で書かれているため、--grid（既定60 ticks）へ
 * 切り上げて長さを揃え、次の音符の開始位置で頭打ちにする。
 */
"use strict";
const fs = require("fs");

function parseArgs(argv) {
  const args = { midiPath: null, bpm: 100, grid: 60, out: null };
  for (let i = 2; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--bpm") args.bpm = Number(argv[++i]);
    else if (a === "--grid") args.grid = Number(argv[++i]);
    else if (a === "--out") args.out = argv[++i];
    else if (!args.midiPath) args.midiPath = a;
  }
  return args;
}

function main() {
  const args = parseArgs(process.argv);
  if (!args.midiPath || !isFinite(args.bpm) || args.bpm <= 0 || !isFinite(args.grid) || args.grid <= 0) {
    console.error("使い方: node tools/noteflight2pitch.js <input.mid> [--bpm 100] [--grid 60] [--out output.json]");
    process.exit(1);
  }
  let MidiParser;
  try { MidiParser = require("midi-file-parser"); } catch (e) {
    console.error("midi-file-parser が見つかりません。 npm install midi-file-parser を実行してください。");
    process.exit(1);
  }
  const midi = MidiParser(fs.readFileSync(args.midiPath, "binary"));
  const tpq = midi.header.ticksPerBeat || 480;
  const secPerTick = 60 / args.bpm / tpq;

  const raw = [];
  for (const track of midi.tracks) {
    let abs = 0;
    const on = new Map();
    for (const ev of track) {
      abs += ev.deltaTime;
      if (ev.subtype === "noteOn" && ev.velocity > 0) {
        on.set(ev.noteNumber + "_" + ev.channel, abs);
      } else if (ev.subtype === "noteOff" || (ev.subtype === "noteOn" && ev.velocity === 0)) {
        const key = ev.noteNumber + "_" + ev.channel;
        const start = on.get(key);
        if (start != null) {
          on.delete(key);
          raw.push({ start: start, end: abs, midi: ev.noteNumber });
        }
      }
    }
  }
  raw.sort(function (a, b) { return a.start - b.start || a.midi - b.midi; });

  const notes = raw.map(function (n, i) {
    const next = raw[i + 1];
    let endTick = n.start + Math.ceil((n.end - n.start) / args.grid) * args.grid;
    if (next && endTick > next.start) endTick = next.start;
    return {
      t: +(n.start * secPerTick).toFixed(3),
      d: +((endTick - n.start) * secPerTick).toFixed(3),
      midi: n.midi
    };
  });

  const json = JSON.stringify(notes, null, 2);
  if (args.out) fs.writeFileSync(args.out, json + "\n");
  else console.log(json);
  const last = notes[notes.length - 1];
  console.error("notes=" + notes.length + " bpm=" + args.bpm + " grid=" + args.grid +
    " first=" + (notes[0] ? notes[0].t : "-") + "s last=" + (last ? (last.t + last.d).toFixed(3) : "-") + "s");
}

main();
