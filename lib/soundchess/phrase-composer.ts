import type { Color, PieceSymbol, Square } from "chess.js";

import type { PositionAnalysis } from "@/lib/soundchess/analysis";
import { squareToBoardPosition } from "@/lib/soundchess/board-state";
import type { LivePiece } from "@/lib/soundchess/board-state";
import {
  degreeToSemitone,
  getScaleForColor,
  type SoundSettings,
} from "@/lib/soundchess/modes";

export type PhraseEvent = {
  startTime: number;
  frequency: number;
  duration: number;
  wave: OscillatorType;
  filterType: BiquadFilterType;
  gainValue: number;
  pan: number;
  filterFreq: number;
  reverbSend: number;
};

export type MovedPieceInfo = {
  type: PieceSymbol;
  color: Color;
  from: Square;
  to: Square;
};

const PIECE_PRIMARY_WAVE: Record<PieceSymbol, Record<Color, OscillatorType>> = {
  p: { w: "triangle", b: "sine" },
  r: { w: "triangle", b: "sine" },
  n: { w: "triangle", b: "triangle" },
  b: { w: "triangle", b: "sine" },
  q: { w: "sawtooth", b: "triangle" },
  k: { w: "triangle", b: "sine" },
};

function midiToFreq(midi: number): number {
  return 440 * 2 ** ((midi - 69) / 12);
}

function clamp(min: number, value: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function squareToMidi(square: Square, color: Color, settings: SoundSettings): number {
  const pos = squareToBoardPosition(square);
  const scale = getScaleForColor(settings.variant, color, settings.relation);
  const scaleLen = scale.intervals.length;
  const degree = clamp(1, 1 + Math.round((pos.file * (scaleLen - 1)) / 7), scaleLen);
  const rankOct = Math.floor(pos.rank / 2);
  return (
    48 +
    settings.fundamental.semitone +
    settings.register.semitoneOffset +
    (color === "b" ? -5 : 0) +
    rankOct * 12 +
    degreeToSemitone(scale, degree)
  );
}

function analyticPercent(
  analysis: PositionAnalysis,
  id: string,
  color: Color,
): number {
  const metric =
    analysis.aspects.find((a) => a.id === id) ??
    analysis.overview.find((a) => a.id === id);
  return metric ? (color === "w" ? metric.whitePercent : metric.blackPercent) : 50;
}

export function composeMovePhrase(
  moved: MovedPieceInfo,
  livePieces: LivePiece[],
  analysis: PositionAnalysis,
  settings: SoundSettings,
): PhraseEvent[] {
  const events: PhraseEvent[] = [];
  const wave = PIECE_PRIMARY_WAVE[moved.type][moved.color];
  const destPos = squareToBoardPosition(moved.to);
  const srcPos = squareToBoardPosition(moved.from);
  const pan = destPos.normalizedX * 1.8 - 0.9;
  const isEndgame = analysis.phase === "endgame";

  const initiative = analyticPercent(analysis, "initiative", moved.color);
  const kingSafety = analyticPercent(analysis, "kingSafety", moved.color);
  const centerControl = analyticPercent(analysis, "centerControl", moved.color);

  // 1. Enunciation (0–2s): destination square as pitch, piece timbre
  const enuncMidi = squareToMidi(moved.to, moved.color, settings);
  events.push({
    startTime: 0,
    frequency: midiToFreq(enuncMidi),
    duration: 2.2,
    wave,
    filterType: "bandpass",
    gainValue: 0.013,
    pan,
    filterFreq: clamp(300, 1200 + (kingSafety - 50) * 20, 3200),
    reverbSend: 0.08 + destPos.centerDistance * 0.08,
  });

  // 2. Development (2–8s): own pieces as harmonic pool, contour from move direction
  const ownPieces = livePieces
    .filter((p) => p.color === moved.color && p.type !== "k")
    .slice(0, 8);

  const rankDiff = destPos.rank - srcPos.rank;
  const ascending = moved.color === "w" ? rankDiff > 0 : rankDiff < 0;
  const diagonal =
    Math.abs(destPos.file - srcPos.file) === Math.abs(rankDiff) && rankDiff !== 0;

  const poolMidis = ownPieces
    .map((p) => squareToMidi(p.square, moved.color, settings))
    .sort((a, b) => (ascending ? a - b : diagonal ? b - a : a - b));

  const noteCount = isEndgame ? 3 : Math.min(poolMidis.length, 5);
  const spread = isEndgame ? 2.2 : 1.0;
  const noteDur = isEndgame ? 2.5 : 1.2;

  for (let i = 0; i < noteCount; i++) {
    const midi = poolMidis[i % poolMidis.length];
    events.push({
      startTime: 2 + i * spread,
      frequency: midiToFreq(midi),
      duration: noteDur,
      wave,
      filterType: "bandpass",
      gainValue: 0.009,
      pan: pan * 0.6 + (i % 2 === 0 ? 0.15 : -0.15),
      filterFreq: clamp(300, 900 + centerControl * 12, 2800),
      reverbSend: 0.1 + (i / Math.max(noteCount, 1)) * 0.08,
    });
  }

  // 3. Flourish (8–16s): analysis metrics drive tension and density
  const tense = kingSafety < 45 || initiative > 62;
  const scale = getScaleForColor(settings.variant, moved.color, settings.relation);
  const baseMidi =
    48 +
    settings.fundamental.semitone +
    settings.register.semitoneOffset +
    (moved.color === "b" ? -5 : 0);

  const harmDegrees = tense ? [2, 4, 7, 2] : [1, 3, 5, 3];
  const flourishCount = isEndgame ? 2 : tense ? 5 : 3;
  const flourishSpread = isEndgame ? 3.2 : tense ? 1.4 : 2.2;
  const flourishDur = isEndgame ? 3.5 : tense ? 1.0 : 2.0;

  for (let i = 0; i < flourishCount; i++) {
    const degree = harmDegrees[i % harmDegrees.length];
    const midi = baseMidi + degreeToSemitone(scale, degree) + (i > 1 ? 12 : 0);
    events.push({
      startTime: 8 + i * flourishSpread,
      frequency: midiToFreq(midi),
      duration: flourishDur,
      wave: tense ? "sawtooth" : wave,
      filterType: "bandpass",
      gainValue: tense ? 0.011 : 0.008,
      pan: ((i % 3) - 1) * 0.45,
      filterFreq: clamp(300, tense ? 1800 : 1100, 4000),
      reverbSend: 0.14 + (i / Math.max(flourishCount, 1)) * 0.1,
    });
  }

  // 4. Dissolve (16–20s): slow fade into the drone frequency
  const droneFreq = midiToFreq(
    36 + settings.fundamental.semitone + (moved.color === "b" ? -5 : 0),
  );
  events.push({
    startTime: 16,
    frequency: droneFreq,
    duration: 4.0,
    wave: "sine",
    filterType: "lowpass",
    gainValue: 0.007,
    pan: 0,
    filterFreq: 500,
    reverbSend: 0.22,
  });

  return events;
}
