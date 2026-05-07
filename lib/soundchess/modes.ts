import type { Color, PieceSymbol } from "chess.js";

export type RelationMode = "mirror" | "parallel" | "relative";

export type ModeVariant = {
  id: string;
  name: string;
  intervals: number[];
  parallelIntervals?: number[];
  relativeDegree?: number;
  blurb: string;
};

export type ModeFamily = {
  id: string;
  name: string;
  variants: ModeVariant[];
};

export type ModeCorpus = {
  id: string;
  name: string;
  families: ModeFamily[];
};

export type ActiveModeSelection = {
  corpusIndex: number;
  familyIndex: number;
  variantIndex: number;
};

export type ResolvedScale = {
  intervals: number[];
  rootOffset: number;
};

export type RegisterOption = {
  id: string;
  name: string;
  semitoneOffset: number;
  description: string;
};

export type FundamentalOption = {
  id: string;
  name: string;
  semitone: number;
};

export type SoundSettings = {
  variant: ModeVariant;
  relation: RelationMode;
  fundamental: FundamentalOption;
  register: RegisterOption;
  masterVolume: number;
  droneVolume: number;
  phraseVolume: number;
};

const REDUCED_SCALE_TEMPLATES: Record<number, Record<PieceSymbol, number[]>> = {
  5: {
    k: [1],
    q: [5],
    r: [1, 4],
    b: [3, 5],
    n: [2, 4],
    p: [1, 2, 3, 4, 5, 3, 4, 5],
  },
  6: {
    k: [1],
    q: [5],
    r: [1, 5],
    b: [3, 6],
    n: [2, 4],
    p: [1, 2, 3, 4, 5, 6, 4, 5],
  },
};

const PIECE_SPREAD_BY_FILE: Record<PieceSymbol, number[]> = {
  k: [0, 0, 0, 0, -4, 0, 0, 0],
  q: [0, 0, 0, 4, 0, 0, 0, 0],
  r: [-5, 0, 0, 0, 0, 0, 0, 5],
  b: [0, 0, 3, 0, 0, 3, 0, 0],
  n: [0, -2, 0, 0, 0, 0, 2, 0],
  p: [-5, -3, -1, 1, 1, -1, -3, -5],
};

export const RELATION_OPTIONS: Array<{
  id: RelationMode;
  name: string;
  description: string;
}> = [
  {
    id: "mirror",
    name: "Mirror",
    description: "Both sides share the same mode; only timbre and register diverge.",
  },
  {
    id: "parallel",
    name: "Parallel",
    description: "Black pieces switch to a darker parallel color on the same tonic.",
  },
  {
    id: "relative",
    name: "Relative",
    description: "Black pieces pivot to a relative center while preserving the pitch field.",
  },
];

export const FUNDAMENTAL_OPTIONS: FundamentalOption[] = [
  { id: "c", name: "C", semitone: 0 },
  { id: "c-sharp", name: "C#", semitone: 1 },
  { id: "d", name: "D", semitone: 2 },
  { id: "e-flat", name: "Eb", semitone: 3 },
  { id: "e", name: "E", semitone: 4 },
  { id: "f", name: "F", semitone: 5 },
  { id: "f-sharp", name: "F#", semitone: 6 },
  { id: "g", name: "G", semitone: 7 },
  { id: "a-flat", name: "Ab", semitone: 8 },
  { id: "a", name: "A", semitone: 9 },
  { id: "b-flat", name: "Bb", semitone: 10 },
  { id: "b", name: "B", semitone: 11 },
];

export const REGISTER_OPTIONS: RegisterOption[] = [
  {
    id: "sub",
    name: "Sub",
    semitoneOffset: -12,
    description: "Heavy, cavernous board.",
  },
  {
    id: "low",
    name: "Low",
    semitoneOffset: -5,
    description: "Dense middle-low drone.",
  },
  {
    id: "mid",
    name: "Mid",
    semitoneOffset: 0,
    description: "Balanced orchestral field.",
  },
  {
    id: "high",
    name: "High",
    semitoneOffset: 7,
    description: "Lighter overtone-focused grid.",
  },
];

export const MODE_LIBRARY: ModeCorpus[] = [
  {
    id: "classical",
    name: "Classical",
    families: [
      {
        id: "tonal-core",
        name: "Tonal Core",
        variants: [
          {
            id: "ionian",
            name: "Ionian",
            intervals: [0, 2, 4, 5, 7, 9, 11],
            parallelIntervals: [0, 2, 3, 5, 7, 8, 10],
            relativeDegree: 6,
            blurb: "Clear tonic gravity with bright upper partials.",
          },
          {
            id: "aeolian",
            name: "Aeolian",
            intervals: [0, 2, 3, 5, 7, 8, 10],
            parallelIntervals: [0, 2, 4, 5, 7, 9, 11],
            relativeDegree: 3,
            blurb: "Natural minor field with darker center weight.",
          },
          {
            id: "harmonic-minor",
            name: "Harmonic Minor",
            intervals: [0, 2, 3, 5, 7, 8, 11],
            parallelIntervals: [0, 2, 4, 5, 7, 8, 11],
            relativeDegree: 3,
            blurb: "Minor with a sharp leading tension and dramatic pull.",
          },
          {
            id: "melodic-minor",
            name: "Melodic Minor",
            intervals: [0, 2, 3, 5, 7, 9, 11],
            parallelIntervals: [0, 2, 3, 5, 7, 8, 10],
            relativeDegree: 4,
            blurb: "Fluid minor with luminous top-end motion.",
          },
        ],
      },
      {
        id: "tonal-expansion",
        name: "Expansion",
        variants: [
          {
            id: "harmonic-major",
            name: "Harmonic Major",
            intervals: [0, 2, 4, 5, 7, 8, 11],
            parallelIntervals: [0, 2, 3, 5, 7, 8, 11],
            relativeDegree: 6,
            blurb: "Major brightness with lowered sixth shadow.",
          },
          {
            id: "double-harmonic",
            name: "Double Harmonic",
            intervals: [0, 1, 4, 5, 7, 8, 11],
            parallelIntervals: [0, 1, 3, 5, 7, 8, 10],
            relativeDegree: 5,
            blurb: "Wide augmented gaps and ceremonial gravity.",
          },
          {
            id: "lydian-augmented",
            name: "Lydian Augmented",
            intervals: [0, 2, 4, 6, 8, 9, 11],
            parallelIntervals: [0, 2, 3, 6, 7, 9, 10],
            relativeDegree: 5,
            blurb: "Floating raised fourth and expanded fifth shimmer.",
          },
        ],
      },
    ],
  },
  {
    id: "academic",
    name: "Academic",
    families: [
      {
        id: "church",
        name: "Church Modes",
        variants: [
          {
            id: "dorian",
            name: "Dorian",
            intervals: [0, 2, 3, 5, 7, 9, 10],
            parallelIntervals: [0, 2, 3, 5, 7, 8, 10],
            relativeDegree: 4,
            blurb: "Minor body with lifted sixth, calm but alive.",
          },
          {
            id: "phrygian",
            name: "Phrygian",
            intervals: [0, 1, 3, 5, 7, 8, 10],
            parallelIntervals: [0, 2, 4, 5, 7, 9, 10],
            relativeDegree: 2,
            blurb: "Compressed second, intimate and shadowed.",
          },
          {
            id: "lydian",
            name: "Lydian",
            intervals: [0, 2, 4, 6, 7, 9, 11],
            parallelIntervals: [0, 2, 4, 5, 7, 9, 10],
            relativeDegree: 5,
            blurb: "Raised fourth and open harmonic ceiling.",
          },
          {
            id: "mixolydian",
            name: "Mixolydian",
            intervals: [0, 2, 4, 5, 7, 9, 10],
            parallelIntervals: [0, 2, 3, 5, 7, 9, 10],
            relativeDegree: 5,
            blurb: "Dominant warmth with softened leading pull.",
          },
          {
            id: "locrian",
            name: "Locrian",
            intervals: [0, 1, 3, 5, 6, 8, 10],
            parallelIntervals: [0, 1, 4, 5, 7, 8, 10],
            relativeDegree: 2,
            blurb: "Unstable diminished frame and tense foundation.",
          },
        ],
      },
      {
        id: "symmetric",
        name: "Symmetric",
        variants: [
          {
            id: "whole-tone",
            name: "Whole Tone",
            intervals: [0, 2, 4, 6, 8, 10],
            parallelIntervals: [0, 1, 3, 4, 6, 8, 10],
            relativeDegree: 5,
            blurb: "Even, hovering, suspended without strong gravity.",
          },
          {
            id: "half-whole",
            name: "Half-Whole Dim.",
            intervals: [0, 1, 3, 4, 6, 7, 9, 10],
            parallelIntervals: [0, 2, 3, 5, 6, 8, 9, 11],
            relativeDegree: 5,
            blurb: "Octatonic tension with crystalline edges.",
          },
          {
            id: "whole-half",
            name: "Whole-Half Dim.",
            intervals: [0, 2, 3, 5, 6, 8, 9, 11],
            parallelIntervals: [0, 1, 3, 4, 6, 7, 9, 10],
            relativeDegree: 5,
            blurb: "Rotated octatonic color, darker on the floor.",
          },
          {
            id: "enigmatic",
            name: "Enigmatic",
            intervals: [0, 1, 4, 6, 8, 10, 11],
            parallelIntervals: [0, 1, 3, 5, 7, 8, 10],
            relativeDegree: 4,
            blurb: "Academic tension with severe contour changes.",
          },
        ],
      },
    ],
  },
  {
    id: "jazz",
    name: "Jazz",
    families: [
      {
        id: "modern",
        name: "Modern Minor",
        variants: [
          {
            id: "lydian-dominant",
            name: "Lydian Dominant",
            intervals: [0, 2, 4, 6, 7, 9, 10],
            parallelIntervals: [0, 2, 3, 6, 7, 8, 10],
            relativeDegree: 5,
            blurb: "Bright dominant tension with spectral lift.",
          },
          {
            id: "altered",
            name: "Altered",
            intervals: [0, 1, 3, 4, 6, 8, 10],
            parallelIntervals: [0, 1, 3, 5, 6, 8, 10],
            relativeDegree: 3,
            blurb: "Compressed dissonance, good for unstable black fields.",
          },
          {
            id: "acoustic",
            name: "Acoustic",
            intervals: [0, 2, 4, 6, 7, 9, 10],
            parallelIntervals: [0, 2, 3, 6, 7, 8, 10],
            relativeDegree: 5,
            blurb: "Overtone-driven dominant mode with open shimmer.",
          },
        ],
      },
      {
        id: "bebop",
        name: "Bebop",
        variants: [
          {
            id: "bebop-major",
            name: "Bebop Major",
            intervals: [0, 2, 4, 5, 7, 8, 9, 11],
            parallelIntervals: [0, 2, 3, 5, 7, 8, 9, 10],
            relativeDegree: 6,
            blurb: "Eight-note bright line with rolling internal motion.",
          },
          {
            id: "bebop-dominant",
            name: "Bebop Dominant",
            intervals: [0, 2, 4, 5, 7, 9, 10, 11],
            parallelIntervals: [0, 2, 3, 5, 7, 9, 10, 11],
            relativeDegree: 5,
            blurb: "Dominant engine with dense passing-tone grain.",
          },
          {
            id: "blues-dominant",
            name: "Blues Dominant",
            intervals: [0, 2, 3, 4, 7, 9, 10],
            parallelIntervals: [0, 2, 3, 5, 7, 8, 10],
            relativeDegree: 4,
            blurb: "Hybrid jazz-blues field with small abrasions.",
          },
        ],
      },
    ],
  },
  {
    id: "popular",
    name: "Popular",
    families: [
      {
        id: "pentatonic",
        name: "Pentatonic",
        variants: [
          {
            id: "major-pentatonic",
            name: "Major Pentatonic",
            intervals: [0, 2, 4, 7, 9],
            parallelIntervals: [0, 3, 5, 7, 10],
            relativeDegree: 4,
            blurb: "Open, consonant, forgiving in large clusters.",
          },
          {
            id: "minor-pentatonic",
            name: "Minor Pentatonic",
            intervals: [0, 3, 5, 7, 10],
            parallelIntervals: [0, 2, 4, 7, 9],
            relativeDegree: 3,
            blurb: "Compact dark sonority with solid drone behavior.",
          },
          {
            id: "suspended-pentatonic",
            name: "Suspended Pent.",
            intervals: [0, 2, 5, 7, 10],
            parallelIntervals: [0, 3, 5, 7, 10],
            relativeDegree: 4,
            blurb: "No third, less tonal lock, more floating neutrality.",
          },
        ],
      },
      {
        id: "blues",
        name: "Blues",
        variants: [
          {
            id: "minor-blues",
            name: "Minor Blues",
            intervals: [0, 3, 5, 6, 7, 10],
            parallelIntervals: [0, 2, 3, 4, 7, 9],
            relativeDegree: 4,
            blurb: "Dirty hexatonic drag with built-in friction.",
          },
          {
            id: "major-blues",
            name: "Major Blues",
            intervals: [0, 2, 3, 4, 7, 9],
            parallelIntervals: [0, 3, 5, 6, 7, 10],
            relativeDegree: 5,
            blurb: "Major shell with blue inflection in the center.",
          },
          {
            id: "hexatonic-blues",
            name: "Hexatonic Drift",
            intervals: [0, 2, 3, 5, 7, 9],
            parallelIntervals: [0, 3, 5, 7, 8, 10],
            relativeDegree: 4,
            blurb: "Smoother blues variant for richer long drones.",
          },
        ],
      },
    ],
  },
  {
    id: "ethnic",
    name: "Ethnic",
    families: [
      {
        id: "arabic",
        name: "Arabic",
        variants: [
          {
            id: "hijaz",
            name: "Hijaz",
            intervals: [0, 1, 4, 5, 7, 8, 10],
            parallelIntervals: [0, 1, 3, 5, 7, 8, 10],
            relativeDegree: 5,
            blurb: "Immediate augmented-second signature and ritual tension.",
          },
          {
            id: "nahawand",
            name: "Nahawand",
            intervals: [0, 2, 3, 5, 7, 8, 10],
            parallelIntervals: [0, 2, 4, 5, 7, 9, 10],
            relativeDegree: 3,
            blurb: "Arabic minor approximation, dark and stable.",
          },
          {
            id: "bayati",
            name: "Bayati Approx.",
            intervals: [0, 1, 3, 5, 7, 8, 10],
            parallelIntervals: [0, 2, 4, 5, 7, 9, 10],
            relativeDegree: 4,
            blurb: "Close-set lower tetrachord and earthy shadow.",
          },
        ],
      },
      {
        id: "east-asian",
        name: "East Asian",
        variants: [
          {
            id: "hirajoshi",
            name: "Hirajoshi",
            intervals: [0, 2, 3, 7, 8],
            parallelIntervals: [0, 3, 5, 7, 10],
            relativeDegree: 4,
            blurb: "Tight pentatonic with brittle interior tension.",
          },
          {
            id: "insen",
            name: "In Sen",
            intervals: [0, 1, 5, 7, 10],
            parallelIntervals: [0, 3, 5, 7, 10],
            relativeDegree: 4,
            blurb: "Sparse and haunting with a compressed opening cell.",
          },
          {
            id: "yo",
            name: "Yo",
            intervals: [0, 2, 5, 7, 9],
            parallelIntervals: [0, 3, 5, 7, 10],
            relativeDegree: 4,
            blurb: "Bright pentatonic field with restrained tension.",
          },
        ],
      },
      {
        id: "iberian-balkan",
        name: "Iberian / Balkan",
        variants: [
          {
            id: "phrygian-dominant",
            name: "Phrygian Dom.",
            intervals: [0, 1, 4, 5, 7, 8, 10],
            parallelIntervals: [0, 1, 3, 5, 7, 8, 10],
            relativeDegree: 5,
            blurb: "Flamenco edge with dominant fifth pull.",
          },
          {
            id: "hungarian-minor",
            name: "Hungarian Minor",
            intervals: [0, 2, 3, 6, 7, 8, 11],
            parallelIntervals: [0, 2, 4, 6, 7, 9, 11],
            relativeDegree: 4,
            blurb: "Raised fourth and seventh, sharp theatrical contour.",
          },
          {
            id: "ukrainian-dorian",
            name: "Ukrainian Dor.",
            intervals: [0, 2, 3, 6, 7, 9, 10],
            parallelIntervals: [0, 2, 4, 6, 7, 9, 10],
            relativeDegree: 4,
            blurb: "Dorian body with bright fourth split.",
          },
        ],
      },
    ],
  },
  {
    id: "curated",
    name: "Curated",
    families: [
      {
        id: "reunion",
        name: "Reunion",
        variants: [
          {
            id: "reunion-drift",
            name: "Reunion Drift",
            intervals: [0, 2, 4, 6, 7, 9, 10],
            parallelIntervals: [0, 1, 3, 5, 7, 8, 10],
            relativeDegree: 5,
            blurb: "A bright field that curdles into shadow under pressure.",
          },
          {
            id: "prepared-lydian",
            name: "Prepared Lydian",
            intervals: [0, 2, 4, 6, 7, 9, 11],
            parallelIntervals: [0, 2, 3, 6, 7, 8, 10],
            relativeDegree: 5,
            blurb: "Lydian shell with a prepared-instrument softness.",
          },
          {
            id: "teeny-orbit",
            name: "Teeny Orbit",
            intervals: [0, 2, 3, 5, 7, 9, 11],
            parallelIntervals: [0, 2, 3, 5, 7, 8, 10],
            relativeDegree: 4,
            blurb: "Minor orbit with a bright sixth and long decay trails.",
          },
        ],
      },
      {
        id: "monitor",
        name: "Monitor",
        variants: [
          {
            id: "crt-major-drift",
            name: "CRT Major Drift",
            intervals: [0, 2, 4, 5, 7, 9, 10],
            parallelIntervals: [0, 2, 3, 5, 7, 8, 10],
            relativeDegree: 5,
            blurb: "A softened major field made for phosphor haze.",
          },
          {
            id: "black-field-minor",
            name: "Black Field Minor",
            intervals: [0, 1, 3, 5, 7, 8, 10],
            parallelIntervals: [0, 2, 4, 6, 7, 9, 11],
            relativeDegree: 3,
            blurb: "A low-screen minor color with compressed edges.",
          },
          {
            id: "electric-circus",
            name: "Electric Circus",
            intervals: [0, 2, 4, 6, 8, 9, 10],
            parallelIntervals: [0, 1, 3, 5, 7, 8, 10],
            relativeDegree: 5,
            blurb: "Bright unstable field with a synthetic dominant glare.",
          },
        ],
      },
    ],
  },
];

export const PIECE_FAMILY_DEGREES: Record<PieceSymbol, number[]> = {
  k: [1],
  q: [5],
  r: [1, 5],
  b: [3, 6],
  n: [2, 7],
  p: [1, 2, 3, 4, 5, 6, 7, 1],
};

export function getSelectedCorpus(selection: ActiveModeSelection) {
  return MODE_LIBRARY[selection.corpusIndex % MODE_LIBRARY.length];
}

export function getSelectedFamily(selection: ActiveModeSelection) {
  const corpus = getSelectedCorpus(selection);
  return corpus.families[selection.familyIndex % corpus.families.length];
}

export function getSelectedVariant(selection: ActiveModeSelection) {
  const family = getSelectedFamily(selection);
  return family.variants[selection.variantIndex % family.variants.length];
}

export function clampSelection(selection: ActiveModeSelection): ActiveModeSelection {
  const safeCorpus = MODE_LIBRARY[selection.corpusIndex % MODE_LIBRARY.length];
  const safeFamilyIndex = selection.familyIndex % safeCorpus.families.length;
  const safeFamily = safeCorpus.families[safeFamilyIndex];
  const safeVariantIndex = selection.variantIndex % safeFamily.variants.length;

  return {
    corpusIndex: selection.corpusIndex % MODE_LIBRARY.length,
    familyIndex: safeFamilyIndex,
    variantIndex: safeVariantIndex,
  };
}

function defaultRelativeDegree(intervals: number[]) {
  if (intervals.length >= 7) {
    return 6;
  }

  if (intervals.length === 6) {
    return 5;
  }

  if (intervals.length === 5) {
    return 4;
  }

  return Math.max(2, intervals.length - 1);
}

export function getScaleForColor(
  variant: ModeVariant,
  color: Color,
  relation: RelationMode,
): ResolvedScale {
  if (color === "w") {
    return {
      intervals: variant.intervals,
      rootOffset: 0,
    };
  }

  if (relation === "parallel") {
    return {
      intervals: variant.parallelIntervals ?? variant.intervals,
      rootOffset: 0,
    };
  }

  if (relation === "relative") {
    const relativeIndex =
      ((variant.relativeDegree ?? defaultRelativeDegree(variant.intervals)) - 1) %
      variant.intervals.length;

    return {
      intervals: variant.intervals,
      rootOffset: variant.intervals[relativeIndex] ?? 0,
    };
  }

  return {
    intervals: variant.intervals,
    rootOffset: 0,
  };
}

export function degreeToSemitone(scale: ResolvedScale, degree: number) {
  const index = degree - 1;
  const degreeIndex = ((index % scale.intervals.length) + scale.intervals.length) % scale.intervals.length;
  const octave = Math.floor(index / scale.intervals.length);

  return scale.rootOffset + scale.intervals[degreeIndex] + octave * 12;
}

export function resolvePieceDegree(
  pieceType: PieceSymbol,
  originFileIndex: number,
  scaleLength: number,
) {
  const reducedTemplate = REDUCED_SCALE_TEMPLATES[scaleLength];
  const source = reducedTemplate?.[pieceType] ?? PIECE_FAMILY_DEGREES[pieceType];
  const safeIndex = Math.min(source.length - 1, originFileIndex);

  return source[safeIndex];
}

export function resolvePieceSpreadSemitones(
  pieceType: PieceSymbol,
  originFileIndex: number,
) {
  const spreads = PIECE_SPREAD_BY_FILE[pieceType];
  const safeIndex = Math.min(spreads.length - 1, originFileIndex);

  return spreads[safeIndex] ?? 0;
}

export function cueDegreesForScaleLength(scaleLength: number) {
  if (scaleLength >= 7) {
    return [1, 3, 5, 7];
  }

  if (scaleLength === 6) {
    return [1, 3, 5, 6];
  }

  if (scaleLength === 5) {
    return [1, 2, 4, 5];
  }

  return Array.from({ length: scaleLength }, (_, index) => index + 1);
}

export function warningDegreesForScaleLength(scaleLength: number) {
  if (scaleLength >= 7) {
    return [7, 2, 7];
  }

  if (scaleLength === 6) {
    return [6, 2, 6];
  }

  return [5, 2, 5];
}

export function captureDegreesForScaleLength(scaleLength: number) {
  if (scaleLength >= 7) {
    return [5, 3, 2];
  }

  if (scaleLength === 6) {
    return [5, 3, 1];
  }

  return [5, 4, 2];
}
