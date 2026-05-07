import type { Color, PieceSymbol } from "chess.js";

import type { ActionEvent, LivePiece } from "@/lib/soundchess/board-state";
import { squareToBoardPosition } from "@/lib/soundchess/board-state";
import {
  captureDegreesForScaleLength,
  cueDegreesForScaleLength,
  degreeToSemitone,
  getScaleForColor,
  resolvePieceDegree,
  resolvePieceSpreadSemitones,
  warningDegreesForScaleLength,
  type SoundSettings,
} from "@/lib/soundchess/modes";
import { composeMovePhrase, type PhraseEvent } from "@/lib/soundchess/phrase-composer";
import type { PositionAnalysis } from "@/lib/soundchess/analysis";

export type { SoundSettings };

type Wave = OscillatorType;

type DroneOscVoice = { osc: OscillatorNode; gain: GainNode };

type PieceBehavior = {
  baseGain: number;
  brightFilter: number;
  darkFilter: number;
  vibratoCents: number;
  motionRate: number;
  filterMotion: number;
  whiteWave: Wave;
  whiteSecondaryWave: Wave;
  blackWave: Wave;
  blackSecondaryWave: Wave;
  whiteRatio: number;
  blackRatio: number;
  whiteSecondaryGain: number;
  blackSecondaryGain: number;
};

type PieceTarget = {
  frequency: number;
  pan: number;
  filterFrequency: number;
  vibratoRate: number;
  vibratoDepth: number;
  filterLfoRate: number;
  filterLfoDepth: number;
  voiceGain: number;
  reverbSend: number;
  primaryDetune: number;
  secondaryDetune: number;
  primaryWave: Wave;
  secondaryWave: Wave;
  secondaryFrequency: number;
  secondaryGain: number;
};

type VoiceRuntime = {
  pieceId: string;
  primary: OscillatorNode;
  secondary: OscillatorNode;
  primaryGain: GainNode;
  secondaryGain: GainNode;
  filter: BiquadFilterNode;
  panner: StereoPannerNode;
  voiceGain: GainNode;
  reverbSend: GainNode;
  vibratoOsc: OscillatorNode;
  vibratoPrimaryGain: GainNode;
  vibratoSecondaryGain: GainNode;
  filterLfoOsc: OscillatorNode;
  filterLfoGain: GainNode;
};

const PIECE_BEHAVIORS: Record<PieceSymbol, PieceBehavior> = {
  p: {
    baseGain: 0.018,
    brightFilter: 1450,
    darkFilter: 920,
    vibratoCents: 2.2,
    motionRate: 0.038,
    filterMotion: 60,
    whiteWave: "triangle",
    whiteSecondaryWave: "sawtooth",
    blackWave: "sine",
    blackSecondaryWave: "triangle",
    whiteRatio: 2,
    blackRatio: 0.5,
    whiteSecondaryGain: 0.15,
    blackSecondaryGain: 0.24,
  },
  r: {
    baseGain: 0.026,
    brightFilter: 1350,
    darkFilter: 880,
    vibratoCents: 1.6,
    motionRate: 0.03,
    filterMotion: 45,
    whiteWave: "triangle",
    whiteSecondaryWave: "square",
    blackWave: "sine",
    blackSecondaryWave: "triangle",
    whiteRatio: 2,
    blackRatio: 0.5,
    whiteSecondaryGain: 0.1,
    blackSecondaryGain: 0.2,
  },
  n: {
    baseGain: 0.022,
    brightFilter: 1680,
    darkFilter: 1020,
    vibratoCents: 4.8,
    motionRate: 0.076,
    filterMotion: 150,
    whiteWave: "triangle",
    whiteSecondaryWave: "sawtooth",
    blackWave: "triangle",
    blackSecondaryWave: "square",
    whiteRatio: 1.5,
    blackRatio: 0.75,
    whiteSecondaryGain: 0.18,
    blackSecondaryGain: 0.22,
  },
  b: {
    baseGain: 0.024,
    brightFilter: 1820,
    darkFilter: 1060,
    vibratoCents: 3.2,
    motionRate: 0.055,
    filterMotion: 180,
    whiteWave: "triangle",
    whiteSecondaryWave: "sawtooth",
    blackWave: "sine",
    blackSecondaryWave: "triangle",
    whiteRatio: 2,
    blackRatio: 1,
    whiteSecondaryGain: 0.17,
    blackSecondaryGain: 0.18,
  },
  q: {
    baseGain: 0.028,
    brightFilter: 2000,
    darkFilter: 1120,
    vibratoCents: 4.2,
    motionRate: 0.064,
    filterMotion: 210,
    whiteWave: "triangle",
    whiteSecondaryWave: "sawtooth",
    blackWave: "triangle",
    blackSecondaryWave: "square",
    whiteRatio: 2,
    blackRatio: 0.5,
    whiteSecondaryGain: 0.22,
    blackSecondaryGain: 0.26,
  },
  k: {
    baseGain: 0.03,
    brightFilter: 1260,
    darkFilter: 760,
    vibratoCents: 1.8,
    motionRate: 0.026,
    filterMotion: 48,
    whiteWave: "triangle",
    whiteSecondaryWave: "square",
    blackWave: "sine",
    blackSecondaryWave: "triangle",
    whiteRatio: 1,
    blackRatio: 0.5,
    whiteSecondaryGain: 0.08,
    blackSecondaryGain: 0.16,
  },
};

function midiToFrequency(midi: number) {
  return 440 * 2 ** ((midi - 69) / 12);
}

function clamp(min: number, value: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

function setTarget(
  audioParam: AudioParam,
  value: number,
  time: number,
  smoothing: number,
) {
  audioParam.cancelScheduledValues(time);
  audioParam.setTargetAtTime(value, time, smoothing);
}

function createImpulseResponse(
  context: AudioContext,
  durationSeconds: number,
  decay: number,
) {
  const sampleRate = context.sampleRate;
  const length = sampleRate * durationSeconds;
  const impulse = context.createBuffer(2, length, sampleRate);

  for (let channelIndex = 0; channelIndex < impulse.numberOfChannels; channelIndex += 1) {
    const channel = impulse.getChannelData(channelIndex);

    for (let index = 0; index < length; index += 1) {
      const t = index / length;
      channel[index] =
        (Math.random() * 2 - 1) * (1 - t) ** decay * (channelIndex === 0 ? 1 : 0.9);
    }
  }

  return impulse;
}

function createNoiseBuffer(context: AudioContext, durationSeconds: number) {
  const sampleRate = context.sampleRate;
  const length = sampleRate * durationSeconds;
  const buffer = context.createBuffer(1, length, sampleRate);
  const channel = buffer.getChannelData(0);

  for (let index = 0; index < length; index += 1) {
    channel[index] = Math.random() * 2 - 1;
  }

  return buffer;
}

function currentTime(context: AudioContext) {
  return context.currentTime;
}

function settingsSignature(settings: SoundSettings) {
  return [
    settings.variant.id,
    settings.relation,
    settings.fundamental.id,
    settings.register.id,
  ].join(":");
}

function browserAudioContext() {
  const scope = window as Window & typeof globalThis & {
    webkitAudioContext?: typeof AudioContext;
  };

  const Context = scope.AudioContext ?? scope.webkitAudioContext;

  if (!Context) {
    throw new Error("Web Audio API is not available in this browser.");
  }

  return new Context();
}

function computePieceTarget(piece: LivePiece, settings: SoundSettings): PieceTarget {
  const behavior = PIECE_BEHAVIORS[piece.type];
  const scale = getScaleForColor(settings.variant, piece.color, settings.relation);
  const interval = degreeToSemitone(
    scale,
    resolvePieceDegree(piece.type, piece.originFileIndex, scale.intervals.length),
  );
  const position = squareToBoardPosition(piece.square);
  const seedNormalized = piece.seed / 997;
  const spreadSemitones = resolvePieceSpreadSemitones(
    piece.type,
    piece.originFileIndex,
  );
  const baseMidi =
    48 +
    settings.fundamental.semitone +
    settings.register.semitoneOffset +
    piece.registerBias +
    spreadSemitones +
    (piece.color === "w" ? 0 : -5) +
    interval;
  const primaryFrequency = midiToFrequency(baseMidi);
  const secondaryRatio = piece.color === "w" ? behavior.whiteRatio : behavior.blackRatio;
  const depth = position.normalizedY;
  const pan = position.normalizedX * 1.8 - 0.9;
  const filterBase =
    (piece.color === "w" ? behavior.brightFilter : behavior.darkFilter) *
      (1 - depth * 0.28) +
    (position.isDark ? -70 : 95);
  const vibratoRate =
    behavior.motionRate +
    position.centerDistance * 0.04 +
    (position.isDark ? 0.02 : 0) +
    seedNormalized * 0.012;
  const filterLfoRate =
    behavior.motionRate * 0.55 + depth * 0.03 + seedNormalized * 0.008;
  const gainScale =
    behavior.baseGain *
    (piece.color === "w" ? 1 : 0.94) *
    (1 - depth * 0.12) *
    (1 - position.centerDistance * 0.08);

  return {
    frequency: primaryFrequency,
    pan,
    filterFrequency: clamp(240, filterBase, 5200),
    vibratoRate,
    vibratoDepth: behavior.vibratoCents * (1 + position.centerDistance * 0.35),
    filterLfoRate,
    filterLfoDepth: behavior.filterMotion * (0.75 + position.centerDistance * 0.5),
    voiceGain: gainScale,
    reverbSend: clamp(0.02, 0.05 + depth * 0.14 + position.centerDistance * 0.05, 0.26),
    primaryDetune: (seedNormalized - 0.5) * 8,
    secondaryDetune:
      (seedNormalized - 0.5) * 12 + (piece.color === "w" ? 4.5 : -6.5),
    primaryWave: piece.color === "w" ? behavior.whiteWave : behavior.blackWave,
    secondaryWave:
      piece.color === "w" ? behavior.whiteSecondaryWave : behavior.blackSecondaryWave,
    secondaryFrequency: primaryFrequency * secondaryRatio,
    secondaryGain:
      piece.color === "w"
        ? behavior.whiteSecondaryGain
        : behavior.blackSecondaryGain,
  };
}

export class SoundChessAudioEngine {
  private readonly context: AudioContext;
  private readonly dryBus: GainNode;
  private readonly reverbInput: GainNode;
  private readonly reverb: ConvolverNode;
  private readonly reverbTone: BiquadFilterNode;
  private readonly mixBus: GainNode;
  private readonly rumbleCut: BiquadFilterNode;
  private readonly compressor: DynamicsCompressorNode;
  private readonly limiter: DynamicsCompressorNode;
  private readonly outputGain: GainNode;
  private readonly noiseBuffer: AudioBuffer;
  private readonly voices = new Map<string, VoiceRuntime>();
  private settings: SoundSettings;
  private settingsKey: string;

  // Drone
  private droneVoices: DroneOscVoice[] = [];
  private droneMasterGain: GainNode | null = null;
  private droneFilter: BiquadFilterNode | null = null;
  private droneActivePartials = 3;

  constructor(initialSettings: SoundSettings) {
    this.context = browserAudioContext();
    this.settings = initialSettings;
    this.settingsKey = settingsSignature(initialSettings);
    this.dryBus = this.context.createGain();
    this.reverbInput = this.context.createGain();
    this.reverb = this.context.createConvolver();
    this.reverbTone = this.context.createBiquadFilter();
    this.mixBus = this.context.createGain();
    this.rumbleCut = this.context.createBiquadFilter();
    this.compressor = this.context.createDynamicsCompressor();
    this.limiter = this.context.createDynamicsCompressor();
    this.outputGain = this.context.createGain();
    this.noiseBuffer = createNoiseBuffer(this.context, 0.28);

    this.reverb.buffer = createImpulseResponse(this.context, 2.9, 3.5);
    this.reverbTone.type = "lowpass";
    this.reverbTone.frequency.value = 2400;
    this.reverbTone.Q.value = 0.2;

    this.rumbleCut.type = "highpass";
    this.rumbleCut.frequency.value = 38;
    this.rumbleCut.Q.value = 0.65;

    this.compressor.threshold.value = -22;
    this.compressor.knee.value = 20;
    this.compressor.ratio.value = 5;
    this.compressor.attack.value = 0.04;
    this.compressor.release.value = 0.42;

    this.limiter.threshold.value = -4;
    this.limiter.knee.value = 0;
    this.limiter.ratio.value = 20;
    this.limiter.attack.value = 0.003;
    this.limiter.release.value = 0.18;

    this.outputGain.gain.value = 0;

    this.dryBus.connect(this.mixBus);
    this.reverbInput.connect(this.reverb);
    this.reverb.connect(this.reverbTone);
    this.reverbTone.connect(this.mixBus);
    this.mixBus.connect(this.rumbleCut);
    this.rumbleCut.connect(this.compressor);
    this.compressor.connect(this.limiter);
    this.limiter.connect(this.outputGain);
    this.outputGain.connect(this.context.destination);
  }

  async arm() {
    if (this.context.state !== "running") {
      await this.context.resume();
    }
    if (this.droneVoices.length === 0) {
      this.initDrone();
    }
  }

  private initDrone() {
    this.disposeDrone();
    const now = currentTime(this.context);
    const baseFreq = midiToFrequency(36 + this.settings.fundamental.semitone);

    this.droneFilter = this.context.createBiquadFilter();
    this.droneMasterGain = this.context.createGain();
    this.droneFilter.type = "lowpass";
    this.droneFilter.frequency.value = 320;
    this.droneFilter.Q.value = 0.5;
    this.droneFilter.connect(this.droneMasterGain);
    this.droneMasterGain.connect(this.dryBus);

    const voiceDefs: Array<{ ratio: number; wave: OscillatorType; gain: number }> = [
      { ratio: 1.0, wave: "sine", gain: 1.0 },
      { ratio: 1 + 0.4 / baseFreq, wave: "sine", gain: 0.8 },
      { ratio: 2.0, wave: "sine", gain: 0.4 },
      { ratio: 1.5, wave: "sine", gain: 0.35 },
      { ratio: 1.25, wave: "triangle", gain: 0.25 },
    ];

    for (const def of voiceDefs) {
      const osc = this.context.createOscillator();
      const gainNode = this.context.createGain();
      osc.type = def.wave;
      osc.frequency.value = baseFreq * def.ratio;
      gainNode.gain.value = 0.0001;
      osc.connect(gainNode);
      gainNode.connect(this.droneFilter);
      osc.start();
      this.droneVoices.push({ osc, gain: gainNode });
    }

    this.droneActivePartials = 3;
    this.droneMasterGain.gain.value = 1.0;

    for (let i = 0; i < this.droneVoices.length; i++) {
      const def = voiceDefs[i];
      setTarget(this.droneVoices[i].gain.gain, def.gain * 0.042 * this.settings.droneVolume, now, 1.8);
    }
  }

  private updateDroneGain() {
    if (!this.droneMasterGain) {
      return;
    }
    const now = currentTime(this.context);
    const voiceGains = [1.0, 0.8, 0.4, 0.35, 0.25];
    for (let i = 0; i < this.droneVoices.length; i++) {
      const baseGain = (voiceGains[i] ?? 0) * 0.042 * this.settings.droneVolume;
      // skip partials that were already faded out
      const partialIndex = i - 2;
      const isDeadPartial = partialIndex >= 0 && partialIndex >= this.droneActivePartials;
      if (!isDeadPartial) {
        setTarget(this.droneVoices[i].gain.gain, baseGain, now, 0.3);
      }
    }
  }

  private disposeDrone() {
    const now = this.context.currentTime;
    for (const voice of this.droneVoices) {
      setTarget(voice.gain.gain, 0.0001, now, 0.3);
      voice.osc.stop(now + 1.5);
      window.setTimeout(() => {
        voice.osc.disconnect();
        voice.gain.disconnect();
      }, 1700);
    }
    this.droneVoices = [];
    this.droneFilter?.disconnect();
    this.droneMasterGain?.disconnect();
    this.droneFilter = null;
    this.droneMasterGain = null;
  }

  private triggerDroneCapture() {
    if (this.droneActivePartials <= 0) {
      return;
    }
    // partials are at indices 2, 3, 4 (octave, 5th, 3rd) — remove from highest
    const partialIndex = 1 + this.droneActivePartials; // 4, 3, 2
    const partial = this.droneVoices[partialIndex];
    if (!partial) {
      return;
    }
    setTarget(partial.gain.gain, 0.0001, currentTime(this.context), 1.4);
    this.droneActivePartials -= 1;
  }

  private triggerDroneCheck() {
    if (!this.droneMasterGain) {
      return;
    }
    const now = currentTime(this.context);
    this.droneMasterGain.gain.cancelScheduledValues(now);
    this.droneMasterGain.gain.setValueAtTime(1.0, now);
    this.droneMasterGain.gain.linearRampToValueAtTime(1.6, now + 0.15);
    this.droneMasterGain.gain.exponentialRampToValueAtTime(1.0, now + 0.9);
  }

  private triggerMovePhrase(events: PhraseEvent[]) {
    const now = currentTime(this.context);
    for (const event of events) {
      const osc = this.context.createOscillator();
      const gainNode = this.context.createGain();
      const filter = this.context.createBiquadFilter();
      const panner = this.context.createStereoPanner();
      const reverbSend = this.context.createGain();

      const startAt = now + event.startTime;
      const endAt = startAt + event.duration;

      osc.type = event.wave;
      osc.frequency.value = event.frequency;
      filter.type = event.filterType;
      filter.frequency.value = event.filterFreq;
      filter.Q.value = 0.9;
      panner.pan.value = event.pan;
      reverbSend.gain.value = event.reverbSend;

      const scaledGain = event.gainValue * this.settings.phraseVolume * 2.5;
      gainNode.gain.setValueAtTime(0.0001, startAt);
      gainNode.gain.exponentialRampToValueAtTime(scaledGain, startAt + 0.05);
      gainNode.gain.exponentialRampToValueAtTime(0.0001, endAt);

      osc.connect(filter);
      filter.connect(panner);
      panner.connect(gainNode);
      gainNode.connect(this.dryBus);
      gainNode.connect(reverbSend);
      reverbSend.connect(this.reverbInput);

      osc.start(startAt);
      osc.stop(endAt + 0.06);

      window.setTimeout(
        () => {
          osc.disconnect();
          filter.disconnect();
          panner.disconnect();
          gainNode.disconnect();
          reverbSend.disconnect();
        },
        (event.startTime + event.duration + 0.4) * 1000,
      );
    }
  }

  private createVoice(piece: LivePiece, target: PieceTarget) {
    const voiceGain = this.context.createGain();
    const primary = this.context.createOscillator();
    const secondary = this.context.createOscillator();
    const primaryGain = this.context.createGain();
    const secondaryGain = this.context.createGain();
    const filter = this.context.createBiquadFilter();
    const panner = this.context.createStereoPanner();
    const reverbSend = this.context.createGain();
    const vibratoOsc = this.context.createOscillator();
    const vibratoPrimaryGain = this.context.createGain();
    const vibratoSecondaryGain = this.context.createGain();
    const filterLfoOsc = this.context.createOscillator();
    const filterLfoGain = this.context.createGain();

    filter.type = "lowpass";
    filter.Q.value = 0.8;
    voiceGain.gain.value = 0;
    primaryGain.gain.value = 1;
    secondaryGain.gain.value = target.secondaryGain;
    reverbSend.gain.value = target.reverbSend;

    primary.connect(primaryGain);
    secondary.connect(secondaryGain);
    primaryGain.connect(filter);
    secondaryGain.connect(filter);
    filter.connect(panner);
    panner.connect(voiceGain);
    voiceGain.connect(this.dryBus);
    voiceGain.connect(reverbSend);
    reverbSend.connect(this.reverbInput);

    vibratoPrimaryGain.gain.value = target.vibratoDepth;
    vibratoSecondaryGain.gain.value = target.vibratoDepth * 1.15;
    vibratoOsc.connect(vibratoPrimaryGain);
    vibratoOsc.connect(vibratoSecondaryGain);
    vibratoPrimaryGain.connect(primary.detune);
    vibratoSecondaryGain.connect(secondary.detune);

    filterLfoGain.gain.value = target.filterLfoDepth;
    filterLfoOsc.connect(filterLfoGain);
    filterLfoGain.connect(filter.frequency);

    primary.type = target.primaryWave;
    secondary.type = target.secondaryWave;
    primary.frequency.value = target.frequency;
    secondary.frequency.value = target.secondaryFrequency;
    primary.detune.value = target.primaryDetune;
    secondary.detune.value = target.secondaryDetune;
    filter.frequency.value = target.filterFrequency;
    panner.pan.value = target.pan;
    vibratoOsc.frequency.value = target.vibratoRate;
    filterLfoOsc.frequency.value = target.filterLfoRate;
    filterLfoOsc.type = squareToBoardPosition(piece.square).isDark ? "triangle" : "sine";

    primary.start();
    secondary.start();
    vibratoOsc.start();
    filterLfoOsc.start();

    const runtime: VoiceRuntime = {
      pieceId: piece.id,
      primary,
      secondary,
      primaryGain,
      secondaryGain,
      filter,
      panner,
      voiceGain,
      reverbSend,
      vibratoOsc,
      vibratoPrimaryGain,
      vibratoSecondaryGain,
      filterLfoOsc,
      filterLfoGain,
    };

    this.voices.set(piece.id, runtime);

    return runtime;
  }

  private updateVoice(
    voice: VoiceRuntime,
    piece: LivePiece,
    settings: SoundSettings,
    smoothing: number,
  ) {
    const now = currentTime(this.context);
    const target = computePieceTarget(piece, settings);

    voice.primary.type = target.primaryWave;
    voice.secondary.type = target.secondaryWave;
    voice.filterLfoOsc.type = squareToBoardPosition(piece.square).isDark
      ? "triangle"
      : "sine";

    setTarget(voice.primary.frequency, target.frequency, now, smoothing);
    setTarget(voice.secondary.frequency, target.secondaryFrequency, now, smoothing);
    setTarget(voice.primary.detune, target.primaryDetune, now, smoothing);
    setTarget(voice.secondary.detune, target.secondaryDetune, now, smoothing);
    setTarget(voice.secondaryGain.gain, target.secondaryGain, now, smoothing);
    setTarget(voice.filter.frequency, target.filterFrequency, now, smoothing);
    setTarget(voice.panner.pan, target.pan, now, 0.25);
    setTarget(voice.voiceGain.gain, target.voiceGain, now, 0.55);
    setTarget(voice.reverbSend.gain, target.reverbSend, now, 0.55);
    setTarget(voice.vibratoOsc.frequency, target.vibratoRate, now, 0.6);
    setTarget(voice.vibratoPrimaryGain.gain, target.vibratoDepth, now, 0.5);
    setTarget(voice.vibratoSecondaryGain.gain, target.vibratoDepth * 1.15, now, 0.5);
    setTarget(voice.filterLfoOsc.frequency, target.filterLfoRate, now, 0.55);
    setTarget(voice.filterLfoGain.gain, target.filterLfoDepth, now, 0.65);
  }

  private releaseVoice(pieceId: string) {
    const voice = this.voices.get(pieceId);

    if (!voice) {
      return;
    }

    const now = currentTime(this.context);
    setTarget(voice.voiceGain.gain, 0.0001, now, 0.55);
    setTarget(voice.reverbSend.gain, 0.0001, now, 0.55);

    const stopAt = now + 2.8;
    voice.primary.stop(stopAt);
    voice.secondary.stop(stopAt);
    voice.vibratoOsc.stop(stopAt);
    voice.filterLfoOsc.stop(stopAt);

    window.setTimeout(() => {
      voice.primary.disconnect();
      voice.secondary.disconnect();
      voice.primaryGain.disconnect();
      voice.secondaryGain.disconnect();
      voice.filter.disconnect();
      voice.panner.disconnect();
      voice.voiceGain.disconnect();
      voice.reverbSend.disconnect();
      voice.vibratoOsc.disconnect();
      voice.vibratoPrimaryGain.disconnect();
      voice.vibratoSecondaryGain.disconnect();
      voice.filterLfoOsc.disconnect();
      voice.filterLfoGain.disconnect();
    }, 3200);

    this.voices.delete(pieceId);
  }

  private updateMasterGain(pieceCount: number) {
    const now = currentTime(this.context);
    const normalization =
      pieceCount === 0
        ? 0
        : 0.2 + 0.38 / Math.sqrt(pieceCount / 5 + 1);
    const target = this.settings.masterVolume * normalization;

    setTarget(this.outputGain.gain, target, now, 0.4);
  }

  private cueFrequencies(
    degrees: number[],
    color: Color,
    registerOffset: number,
  ) {
    const scale = getScaleForColor(this.settings.variant, color, this.settings.relation);

    return degrees.map((degree) => {
      const semitone = degreeToSemitone(scale, degree);
      const midi =
        60 +
        this.settings.fundamental.semitone +
        this.settings.register.semitoneOffset +
        registerOffset +
        (color === "w" ? 0 : -5) +
        semitone;

      return midiToFrequency(midi);
    });
  }

  private triggerSwarm(
    frequencies: number[],
    {
      panStart,
      panEnd,
      durationSeconds,
      wave,
      gainValue,
      spreadSeconds,
      drift = 1.01,
      reverse = false,
    }: {
      panStart: number;
      panEnd: number;
      durationSeconds: number;
      wave: Wave;
      gainValue: number;
      spreadSeconds: number;
      drift?: number;
      reverse?: boolean;
    },
  ) {
    const ordered = reverse ? [...frequencies].reverse() : frequencies;
    const lastIndex = Math.max(ordered.length - 1, 1);

    ordered.forEach((frequency, index) => {
      const now = currentTime(this.context) + index * spreadSeconds;
      const oscillator = this.context.createOscillator();
      const gain = this.context.createGain();
      const filter = this.context.createBiquadFilter();
      const panner = this.context.createStereoPanner();
      const pan = panStart + ((panEnd - panStart) * index) / lastIndex;

      oscillator.type = wave;
      oscillator.frequency.setValueAtTime(frequency, now);
      oscillator.frequency.exponentialRampToValueAtTime(
        frequency * drift,
        now + durationSeconds,
      );
      filter.type = "bandpass";
      filter.frequency.setValueAtTime(clamp(180, frequency * 2.4, 3400), now);
      filter.Q.value = 1.1;
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(gainValue, now + 0.025);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSeconds);
      panner.pan.value = pan;

      oscillator.connect(filter);
      filter.connect(panner);
      panner.connect(gain);
      gain.connect(this.dryBus);

      oscillator.start(now);
      oscillator.stop(now + durationSeconds + 0.03);

      window.setTimeout(() => {
        oscillator.disconnect();
        filter.disconnect();
        panner.disconnect();
        gain.disconnect();
      }, (durationSeconds + spreadSeconds * ordered.length + 0.25) * 1000);
    });
  }

  private triggerModeChangeCue() {
    const degrees = cueDegreesForScaleLength(this.settings.variant.intervals.length);

    this.triggerSwarm(this.cueFrequencies(degrees, "w", 5), {
      panStart: -0.82,
      panEnd: 0.82,
      durationSeconds: 0.62,
      wave: "triangle",
      gainValue: 0.008,
      spreadSeconds: 0.08,
      drift: 1.008,
    });

    this.triggerSwarm(this.cueFrequencies(degrees, "b", -5), {
      panStart: 0.78,
      panEnd: -0.78,
      durationSeconds: 0.78,
      wave: "sine",
      gainValue: 0.007,
      spreadSeconds: 0.1,
      drift: 0.994,
    });
  }

  private triggerCaptureCue(color: Color, pan: number) {
    const degrees = captureDegreesForScaleLength(this.settings.variant.intervals.length);

    this.triggerSwarm(this.cueFrequencies(degrees, color, 0), {
      panStart: pan + 0.16,
      panEnd: pan - 0.16,
      durationSeconds: 0.34,
      wave: color === "w" ? "triangle" : "square",
      gainValue: 0.01,
      spreadSeconds: 0.05,
      drift: 0.988,
      reverse: true,
    });
  }

  private triggerCheckCue(color: Color, pan: number) {
    const degrees = warningDegreesForScaleLength(this.settings.variant.intervals.length);

    this.triggerSwarm(this.cueFrequencies(degrees, color, 4), {
      panStart: pan - 0.1,
      panEnd: pan + 0.1,
      durationSeconds: 0.42,
      wave: "square",
      gainValue: 0.007,
      spreadSeconds: 0.09,
      drift: 1.002,
    });
  }

  private triggerCheckmateCue(color: Color) {
    const scaleLength = this.settings.variant.intervals.length;
    const tollDegrees = scaleLength >= 7 ? [1, 5, 3, 1] : [1, 4, 3, 1];

    this.triggerSwarm(this.cueFrequencies(tollDegrees, color, -12), {
      panStart: -0.46,
      panEnd: 0.46,
      durationSeconds: 1.18,
      wave: color === "w" ? "sawtooth" : "triangle",
      gainValue: 0.007,
      spreadSeconds: 0.16,
      drift: 0.996,
    });
  }

  private triggerTransportCue(kind: "undo" | "reset") {
    const degrees = kind === "reset" ? [1, 4, 1] : [5, 3, 1];

    this.triggerSwarm(this.cueFrequencies(degrees, "w", -5), {
      panStart: -0.3,
      panEnd: 0.3,
      durationSeconds: 0.33,
      wave: "triangle",
      gainValue: 0.006,
      spreadSeconds: 0.06,
      drift: kind === "reset" ? 1.004 : 0.992,
      reverse: kind === "undo",
    });
  }

  sync(pieces: LivePiece[], settings: SoundSettings) {
    const nextSettingsKey = settingsSignature(settings);
    const sceneShift = nextSettingsKey !== this.settingsKey;
    const prevDroneVolume = this.settings.droneVolume;

    this.settings = settings;
    const liveIds = new Set(pieces.map((piece) => piece.id));

    for (const [pieceId] of this.voices) {
      if (!liveIds.has(pieceId)) {
        this.releaseVoice(pieceId);
      }
    }

    for (const piece of pieces) {
      const runtime = this.voices.get(piece.id);

      if (!runtime) {
        const target = computePieceTarget(piece, settings);
        this.createVoice(piece, target);
      }
    }

    for (const piece of pieces) {
      const runtime = this.voices.get(piece.id);

      if (runtime) {
        this.updateVoice(runtime, piece, settings, sceneShift ? 1.12 : 0.42);
      }
    }

    this.updateMasterGain(pieces.length);
    if (sceneShift || settings.droneVolume !== prevDroneVolume) {
      this.updateDroneGain();
    }
    this.settingsKey = nextSettingsKey;
  }

  private triggerPing(
    frequency: number,
    pan: number,
    durationSeconds: number,
    wave: Wave,
    gainValue: number,
  ) {
    const now = currentTime(this.context);
    const oscillator = this.context.createOscillator();
    const gain = this.context.createGain();
    const panner = this.context.createStereoPanner();
    const filter = this.context.createBiquadFilter();

    filter.type = "bandpass";
    filter.frequency.value = clamp(220, frequency * 2.2, 2800);
    filter.Q.value = 1.6;
    oscillator.type = wave;
    oscillator.frequency.setValueAtTime(frequency, now);
    oscillator.frequency.exponentialRampToValueAtTime(
      frequency * 1.02,
      now + durationSeconds,
    );
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(gainValue, now + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSeconds);
    panner.pan.value = pan;

    oscillator.connect(filter);
    filter.connect(panner);
    panner.connect(gain);
    gain.connect(this.dryBus);

    oscillator.start(now);
    oscillator.stop(now + durationSeconds + 0.02);

    window.setTimeout(() => {
      oscillator.disconnect();
      filter.disconnect();
      panner.disconnect();
      gain.disconnect();
    }, (durationSeconds + 0.2) * 1000);
  }

  private triggerCaptureNoise(pan: number) {
    const now = currentTime(this.context);
    const source = this.context.createBufferSource();
    const filter = this.context.createBiquadFilter();
    const panner = this.context.createStereoPanner();
    const gain = this.context.createGain();

    source.buffer = this.noiseBuffer;
    filter.type = "bandpass";
    filter.frequency.value = 760;
    filter.Q.value = 0.75;
    panner.pan.value = pan;
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.03, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.22);

    source.connect(filter);
    filter.connect(panner);
    panner.connect(gain);
    gain.connect(this.dryBus);

    source.start(now);
    source.stop(now + 0.24);

    window.setTimeout(() => {
      source.disconnect();
      filter.disconnect();
      panner.disconnect();
      gain.disconnect();
    }, 380);
  }

  performAction(action: ActionEvent | null, pieces: LivePiece[], analysis?: PositionAnalysis) {
    if (!action) {
      return;
    }

    if (action.kind === "mode-change") {
      this.triggerModeChangeCue();
      return;
    }

    if (action.kind === "undo" || action.kind === "reset") {
      this.triggerTransportCue(action.kind);
      if (action.kind === "reset") {
        this.initDrone();
      }
      return;
    }

    if (action.kind !== "move") {
      return;
    }

    const movedPiece = pieces.find((piece) => piece.square === action.to);

    if (!movedPiece) {
      return;
    }

    const target = computePieceTarget(movedPiece, this.settings);
    this.triggerPing(
      movedPiece.color === "w" ? target.frequency * 2 : target.frequency * 1.5,
      target.pan,
      0.28,
      movedPiece.color === "w" ? "triangle" : "sine",
      0.018,
    );

    if (action.capture) {
      this.triggerCaptureNoise(target.pan);
      this.triggerCaptureCue(movedPiece.color, target.pan);
      this.triggerDroneCapture();
    }

    if (action.check) {
      this.triggerCheckCue(movedPiece.color, target.pan);
      this.triggerDroneCheck();
    }

    if (action.checkmate) {
      this.triggerCheckmateCue(movedPiece.color);
    }

    if (analysis) {
      const phrase = composeMovePhrase(
        { type: movedPiece.type, color: movedPiece.color, from: action.from, to: action.to },
        pieces,
        analysis,
        this.settings,
      );
      this.triggerMovePhrase(phrase);
    }
  }

  dispose() {
    for (const [pieceId] of this.voices) {
      this.releaseVoice(pieceId);
    }
    this.disposeDrone();

    window.setTimeout(() => {
      void this.context.close();
    }, 100);
  }
}
