import { Chess, type Color, type Move, type PieceSymbol, type Square } from "chess.js";

const FILES = ["a", "b", "c", "d", "e", "f", "g", "h"] as const;
const CORE_CENTER = ["d4", "e4", "d5", "e5"] as const;
const EXTENDED_CENTER = [
  "c3",
  "d3",
  "e3",
  "f3",
  "c4",
  "d4",
  "e4",
  "f4",
  "c5",
  "d5",
  "e5",
  "f5",
  "c6",
  "d6",
  "e6",
  "f6",
] as const;

const MATERIAL_VALUES: Record<PieceSymbol, number> = {
  p: 100,
  n: 320,
  b: 330,
  r: 500,
  q: 900,
  k: 0,
};

const HOME_MINOR_SQUARES: Record<Color, Set<Square>> = {
  w: new Set(["b1", "c1", "f1", "g1"]),
  b: new Set(["b8", "c8", "f8", "g8"]),
};

const HOME_QUEEN_SQUARE: Record<Color, Square> = {
  w: "d1",
  b: "d8",
};

const HOME_KING_SQUARE: Record<Color, Square> = {
  w: "e1",
  b: "e8",
};

const HOME_RANK: Record<Color, number> = {
  w: 0,
  b: 7,
};

const CASTLED_FILES = new Set([2, 6]);

export type AnalysisAspectId =
  | "material"
  | "kingSafety"
  | "pieceActivity"
  | "pawnStructure"
  | "mobility"
  | "centerControl"
  | "development"
  | "space"
  | "passedPawns"
  | "initiative";

export type OverviewMetricId = "quality" | "position" | "mateOdds";

export type AnalysisMetric = {
  id: AnalysisAspectId | OverviewMetricId;
  label: string;
  description: string;
  whitePercent: number;
  blackPercent: number;
  leader: Color | "equal";
};

export type PositionAnalysis = {
  phase: "opening" | "middlegame" | "endgame";
  leadSummary: string;
  overview: AnalysisMetric[];
  aspects: AnalysisMetric[];
};

type BoardPiece = {
  square: Square;
  file: number;
  rank: number;
  type: PieceSymbol;
  color: Color;
};

type SideValues = Record<Color, number>;
type AttackState = {
  counts: Map<Square, number>;
  byPiece: Map<string, Square[]>;
};
type PhaseWeights = Record<AnalysisAspectId, number>;

const ASPECT_META: Array<{
  id: AnalysisAspectId;
  label: string;
  description: string;
  scale: number;
}> = [
  {
    id: "material",
    label: "Material",
    description: "Pieces and pawns left on the board, plus pair bonuses.",
    scale: 260,
  },
  {
    id: "kingSafety",
    label: "King Safety",
    description: "Shelter, open files, local pressure, and king exposure.",
    scale: 14,
  },
  {
    id: "pieceActivity",
    label: "Piece Activity",
    description: "Reach, central presence, open lines, and useful placement.",
    scale: 18,
  },
  {
    id: "pawnStructure",
    label: "Pawn Structure",
    description: "Islands, doubled pawns, isolation, and pawn connectivity.",
    scale: 16,
  },
  {
    id: "mobility",
    label: "Mobility",
    description: "How many useful moves and controlled squares each side has.",
    scale: 16,
  },
  {
    id: "centerControl",
    label: "Center Control",
    description: "Occupation and pressure over the core and extended center.",
    scale: 14,
  },
  {
    id: "development",
    label: "Development",
    description: "Minor pieces out, castling, and rook connection.",
    scale: 12,
  },
  {
    id: "space",
    label: "Space",
    description: "Territory claimed in the enemy half and room to operate.",
    scale: 14,
  },
  {
    id: "passedPawns",
    label: "Passed Pawns",
    description: "Clear runners, promotion potential, and protected passers.",
    scale: 10,
  },
  {
    id: "initiative",
    label: "Initiative",
    description: "Checks, captures, tempo, and forcing pressure.",
    scale: 14,
  },
];

const OVERVIEW_META: Array<{
  id: OverviewMetricId;
  label: string;
  description: string;
  scale: number;
}> = [
  {
    id: "quality",
    label: "Quality",
    description: "Overall health of the position, balancing tactics and structure.",
    scale: 8,
  },
  {
    id: "position",
    label: "Position",
    description: "Strategic pull from space, center, development, and placement.",
    scale: 7,
  },
  {
    id: "mateOdds",
    label: "Mate Odds",
    description: "Near-term mating pull from attack potential and king weakness.",
    scale: 9,
  },
];

const QUALITY_WEIGHTS: Record<PositionAnalysis["phase"], PhaseWeights> = {
  opening: {
    material: 0.18,
    kingSafety: 0.14,
    pieceActivity: 0.1,
    pawnStructure: 0.08,
    mobility: 0.08,
    centerControl: 0.12,
    development: 0.15,
    space: 0.07,
    passedPawns: 0.02,
    initiative: 0.06,
  },
  middlegame: {
    material: 0.2,
    kingSafety: 0.16,
    pieceActivity: 0.13,
    pawnStructure: 0.1,
    mobility: 0.1,
    centerControl: 0.08,
    development: 0.07,
    space: 0.06,
    passedPawns: 0.03,
    initiative: 0.07,
  },
  endgame: {
    material: 0.24,
    kingSafety: 0.14,
    pieceActivity: 0.12,
    pawnStructure: 0.11,
    mobility: 0.08,
    centerControl: 0.06,
    development: 0.02,
    space: 0.07,
    passedPawns: 0.1,
    initiative: 0.06,
  },
};

const POSITION_WEIGHTS: Record<PositionAnalysis["phase"], PhaseWeights> = {
  opening: {
    material: 0.08,
    kingSafety: 0.14,
    pieceActivity: 0.12,
    pawnStructure: 0.1,
    mobility: 0.08,
    centerControl: 0.16,
    development: 0.18,
    space: 0.08,
    passedPawns: 0.01,
    initiative: 0.05,
  },
  middlegame: {
    material: 0.06,
    kingSafety: 0.16,
    pieceActivity: 0.16,
    pawnStructure: 0.13,
    mobility: 0.11,
    centerControl: 0.11,
    development: 0.06,
    space: 0.11,
    passedPawns: 0.04,
    initiative: 0.06,
  },
  endgame: {
    material: 0.08,
    kingSafety: 0.12,
    pieceActivity: 0.14,
    pawnStructure: 0.14,
    mobility: 0.12,
    centerControl: 0.07,
    development: 0.01,
    space: 0.12,
    passedPawns: 0.14,
    initiative: 0.06,
  },
};

function opposite(color: Color): Color {
  return color === "w" ? "b" : "w";
}

function createSideValues(value = 0): SideValues {
  return { w: value, b: value };
}

function squareAt(file: number, rank: number): Square | null {
  if (file < 0 || file > 7 || rank < 0 || rank > 7) {
    return null;
  }

  return `${FILES[file]}${rank + 1}` as Square;
}

function buildPieces(game: Chess): BoardPiece[] {
  const rows = game.board();
  const pieces: BoardPiece[] = [];

  for (let rowIndex = 0; rowIndex < rows.length; rowIndex += 1) {
    for (let file = 0; file < rows[rowIndex].length; file += 1) {
      const piece = rows[rowIndex][file];

      if (!piece) {
        continue;
      }

      const rank = 7 - rowIndex;
      pieces.push({
        square: piece.square as Square,
        file,
        rank,
        type: piece.type,
        color: piece.color,
      });
    }
  }

  return pieces;
}

function occupancyMap(pieces: BoardPiece[]) {
  return new Map(pieces.map((piece) => [piece.square, piece]));
}

function attacksFromPiece(piece: BoardPiece, occupancy: Map<Square, BoardPiece>) {
  const squares: Square[] = [];
  const push = (file: number, rank: number) => {
    const square = squareAt(file, rank);

    if (square) {
      squares.push(square);
      return occupancy.get(square) ?? null;
    }

    return null;
  };

  if (piece.type === "p") {
    const direction = piece.color === "w" ? 1 : -1;
    push(piece.file - 1, piece.rank + direction);
    push(piece.file + 1, piece.rank + direction);
    return squares;
  }

  if (piece.type === "n") {
    const jumps = [
      [-2, -1],
      [-2, 1],
      [-1, -2],
      [-1, 2],
      [1, -2],
      [1, 2],
      [2, -1],
      [2, 1],
    ];

    for (const [fileOffset, rankOffset] of jumps) {
      push(piece.file + fileOffset, piece.rank + rankOffset);
    }

    return squares;
  }

  if (piece.type === "k") {
    for (let fileOffset = -1; fileOffset <= 1; fileOffset += 1) {
      for (let rankOffset = -1; rankOffset <= 1; rankOffset += 1) {
        if (fileOffset === 0 && rankOffset === 0) {
          continue;
        }

        push(piece.file + fileOffset, piece.rank + rankOffset);
      }
    }

    return squares;
  }

  const directions =
    piece.type === "b"
      ? [
          [-1, -1],
          [-1, 1],
          [1, -1],
          [1, 1],
        ]
      : piece.type === "r"
        ? [
            [-1, 0],
            [1, 0],
            [0, -1],
            [0, 1],
          ]
        : [
            [-1, -1],
            [-1, 1],
            [1, -1],
            [1, 1],
            [-1, 0],
            [1, 0],
            [0, -1],
            [0, 1],
          ];

  for (const [fileOffset, rankOffset] of directions) {
    let currentFile = piece.file + fileOffset;
    let currentRank = piece.rank + rankOffset;

    while (true) {
      const target = squareAt(currentFile, currentRank);

      if (!target) {
        break;
      }

      squares.push(target);

      if (occupancy.get(target)) {
        break;
      }

      currentFile += fileOffset;
      currentRank += rankOffset;
    }
  }

  return squares;
}

function buildAttackState(
  pieces: BoardPiece[],
  occupancy: Map<Square, BoardPiece>,
): Record<Color, AttackState> {
  const state: Record<Color, AttackState> = {
    w: { counts: new Map(), byPiece: new Map() },
    b: { counts: new Map(), byPiece: new Map() },
  };

  for (const piece of pieces) {
    const key = `${piece.type}:${piece.square}`;
    const attacks = attacksFromPiece(piece, occupancy);

    state[piece.color].byPiece.set(key, attacks);

    for (const square of attacks) {
      state[piece.color].counts.set(
        square,
        (state[piece.color].counts.get(square) ?? 0) + 1,
      );
    }
  }

  return state;
}

function pieceKey(piece: BoardPiece) {
  return `${piece.type}:${piece.square}`;
}

function centerDistance(piece: BoardPiece) {
  return Math.abs(piece.file - 3.5) + Math.abs(piece.rank - 3.5);
}

function turnAdjustedGame(game: Chess, color: Color) {
  const parts = game.fen().split(" ");
  parts[1] = color;

  try {
    return new Chess(parts.join(" "));
  } catch {
    return new Chess(game.fen());
  }
}

function legalMovesByColor(game: Chess): Record<Color, Move[]> {
  return {
    w: turnAdjustedGame(game, "w").moves({ verbose: true }),
    b: turnAdjustedGame(game, "b").moves({ verbose: true }),
  };
}

function isCastled(king: BoardPiece | undefined) {
  if (!king) {
    return false;
  }

  return king.rank === HOME_RANK[king.color] && CASTLED_FILES.has(king.file);
}

function kingZone(king: BoardPiece | undefined) {
  if (!king) {
    return [];
  }

  const zone: Square[] = [];

  for (let fileOffset = -1; fileOffset <= 1; fileOffset += 1) {
    for (let rankOffset = -1; rankOffset <= 1; rankOffset += 1) {
      const square = squareAt(king.file + fileOffset, king.rank + rankOffset);

      if (square) {
        zone.push(square);
      }
    }
  }

  return zone;
}

function isEnemyHalf(piece: BoardPiece, color: Color) {
  return color === "w" ? piece.rank >= 4 : piece.rank <= 3;
}

function isPassedPawn(piece: BoardPiece, enemyPawns: BoardPiece[]) {
  if (piece.type !== "p") {
    return false;
  }

  return !enemyPawns.some((pawn) => {
    const sameCorridor = Math.abs(pawn.file - piece.file) <= 1;

    if (!sameCorridor) {
      return false;
    }

    return piece.color === "w" ? pawn.rank > piece.rank : pawn.rank < piece.rank;
  });
}

function isPawnProtected(piece: BoardPiece, occupancy: Map<Square, BoardPiece>) {
  const supportRank = piece.color === "w" ? piece.rank - 1 : piece.rank + 1;
  const supportSquares = [
    squareAt(piece.file - 1, supportRank),
    squareAt(piece.file + 1, supportRank),
  ];

  return supportSquares.some((square) => {
    if (!square) {
      return false;
    }

    const support = occupancy.get(square);
    return support?.color === piece.color && support.type === "p";
  });
}

function rooksConnected(
  color: Color,
  pieces: BoardPiece[],
  occupancy: Map<Square, BoardPiece>,
) {
  const rooks = pieces
    .filter((piece) => piece.color === color && piece.type === "r")
    .sort((left, right) => left.file - right.file);

  if (rooks.length < 2) {
    return false;
  }

  const [leftRook, rightRook] = rooks;

  if (leftRook.rank !== HOME_RANK[color] || rightRook.rank !== HOME_RANK[color]) {
    return false;
  }

  for (let file = leftRook.file + 1; file < rightRook.file; file += 1) {
    const square = squareAt(file, HOME_RANK[color]);

    if (square && occupancy.get(square)) {
      return false;
    }
  }

  return true;
}

function countOpenKingFiles(color: Color, king: BoardPiece | undefined, pawns: BoardPiece[]) {
  if (!king) {
    return 0;
  }

  const files = [king.file - 1, king.file, king.file + 1].filter(
    (file) => file >= 0 && file <= 7,
  );

  return files.filter(
    (file) => !pawns.some((pawn) => pawn.color === color && pawn.file === file),
  ).length;
}

function bishopPairBonus(pieces: BoardPiece[], color: Color) {
  return pieces.filter((piece) => piece.color === color && piece.type === "b").length >= 2
    ? 35
    : 0;
}

function countPieceType(pieces: BoardPiece[], color: Color, type: PieceSymbol) {
  return pieces.filter((piece) => piece.color === color && piece.type === type).length;
}

function detectPhase(pieces: BoardPiece[]): PositionAnalysis["phase"] {
  const nonPawnMaterial = pieces.reduce((total, piece) => {
    if (piece.type === "p" || piece.type === "k") {
      return total;
    }

    return total + MATERIAL_VALUES[piece.type];
  }, 0);

  if (nonPawnMaterial >= 5200) {
    return "opening";
  }

  if (nonPawnMaterial >= 2400) {
    return "middlegame";
  }

  return "endgame";
}

function kingInCheck(game: Chess, color: Color) {
  return turnAdjustedGame(game, color).isCheck();
}

function forcingMoveCounts(moves: Move[]) {
  let checks = 0;
  let captures = 0;

  for (const move of moves) {
    if (move.san.includes("+") || move.san.includes("#")) {
      checks += 1;
    }

    if (move.flags.includes("c") || move.flags.includes("e")) {
      captures += 1;
    }
  }

  return { checks, captures };
}

function materialScores(pieces: BoardPiece[]) {
  const scores = createSideValues();

  for (const piece of pieces) {
    scores[piece.color] += MATERIAL_VALUES[piece.type];
  }

  scores.w += bishopPairBonus(pieces, "w");
  scores.b += bishopPairBonus(pieces, "b");

  return scores;
}

function kingSafetyScores(
  game: Chess,
  pieces: BoardPiece[],
  attackState: Record<Color, AttackState>,
  phase: PositionAnalysis["phase"],
  occupancy: Map<Square, BoardPiece>,
) {
  const scores = createSideValues();

  for (const color of ["w", "b"] as const) {
    const sidePieces = pieces.filter((piece) => piece.color === color);
    const pawns = sidePieces.filter((piece) => piece.type === "p");
    const king = sidePieces.find((piece) => piece.type === "k");
    const enemy = opposite(color);
    const zone = kingZone(king);
    const shieldSquares = zone.filter((square) => {
      const occupant = occupancy.get(square);
      return occupant?.type === "p" && occupant.color === color;
    }).length;
    const pressure = zone.reduce(
      (total, square) => total + (attackState[enemy].counts.get(square) ?? 0),
      0,
    );
    const exposedFiles = countOpenKingFiles(color, king, pawns);
    const centerPenalty =
      phase === "endgame" || !king ? 0 : Math.max(0, 5 - centerDistance(king)) * 2.4;
    const endgameActivity =
      phase === "endgame" && king ? Math.max(0, 5.5 - centerDistance(king)) * 3.2 : 0;

    scores[color] =
      44 +
      shieldSquares * 5.2 +
      (phase !== "endgame" && isCastled(king) ? 10 : 0) +
      endgameActivity -
      pressure * 3.6 -
      exposedFiles * 4.6 -
      centerPenalty -
      (kingInCheck(game, color) ? 16 : 0);
  }

  return scores;
}

function pieceActivityScores(
  pieces: BoardPiece[],
  attackState: Record<Color, AttackState>,
  pawnFiles: Record<Color, number[]>,
  phase: PositionAnalysis["phase"],
) {
  const scores = createSideValues(14);

  for (const piece of pieces) {
    const key = pieceKey(piece);
    const attacks = attackState[piece.color].byPiece.get(key)?.length ?? 0;
    const centerPull = Math.max(0, 6.5 - centerDistance(piece));
    const enemy = opposite(piece.color);

    if (piece.type === "p") {
      scores[piece.color] += attacks * 0.8 + (piece.color === "w" ? piece.rank : 7 - piece.rank) * 0.65;
      continue;
    }

    if (piece.type === "n") {
      scores[piece.color] += attacks * 1.9 + centerPull * 1.5;
      if (piece.file >= 2 && piece.file <= 5 && isEnemyHalf(piece, piece.color)) {
        scores[piece.color] += 3;
      }
      continue;
    }

    if (piece.type === "b") {
      scores[piece.color] += attacks * 1.7 + centerPull;
      if (attacks >= 7) {
        scores[piece.color] += 4;
      }
      continue;
    }

    if (piece.type === "r") {
      scores[piece.color] += attacks * 1.35 + centerPull * 0.55;

      if (pawnFiles[piece.color][piece.file] === 0) {
        scores[piece.color] += 4;
      }

      if (pawnFiles[piece.color][piece.file] === 0 && pawnFiles[enemy][piece.file] === 0) {
        scores[piece.color] += 3;
      }
      continue;
    }

    if (piece.type === "q") {
      scores[piece.color] += attacks * 1.12 + centerPull * 0.7;
      continue;
    }

    if (piece.type === "k" && phase === "endgame") {
      scores[piece.color] += centerPull * 1.8;
    }
  }

  return scores;
}

function pawnStructureScores(pawns: Record<Color, BoardPiece[]>, occupancy: Map<Square, BoardPiece>) {
  const scores = createSideValues(48);

  for (const color of ["w", "b"] as const) {
    const fileCounts = Array.from({ length: 8 }, () => 0);

    for (const pawn of pawns[color]) {
      fileCounts[pawn.file] += 1;
    }

    const doubled = fileCounts.reduce((total, count) => total + Math.max(0, count - 1), 0);
    const islands = fileCounts.reduce((total, count, file) => {
      if (count === 0) {
        return total;
      }

      return total + (file === 0 || fileCounts[file - 1] === 0 ? 1 : 0);
    }, 0);
    const isolated = pawns[color].filter((pawn) => {
      const left = pawn.file > 0 ? fileCounts[pawn.file - 1] : 0;
      const right = pawn.file < 7 ? fileCounts[pawn.file + 1] : 0;
      return left === 0 && right === 0;
    }).length;
    const connected = pawns[color].filter((pawn) => {
      return pawns[color].some(
        (candidate) =>
          candidate.square !== pawn.square &&
          Math.abs(candidate.file - pawn.file) === 1 &&
          Math.abs(candidate.rank - pawn.rank) <= 1,
      );
    }).length;
    const chains = pawns[color].filter((pawn) => isPawnProtected(pawn, occupancy)).length;
    const central = pawns[color].filter((pawn) => pawn.file === 3 || pawn.file === 4).length;

    scores[color] +=
      connected * 2.4 +
      chains * 2 +
      central * 3.6 -
      doubled * 6.8 -
      isolated * 5.8 -
      Math.max(0, islands - 1) * 4.2;
  }

  return scores;
}

function mobilityScores(
  legalMoves: Record<Color, Move[]>,
  attackState: Record<Color, AttackState>,
) {
  return {
    w: 12 + legalMoves.w.length * 1.15 + attackState.w.counts.size * 0.34,
    b: 12 + legalMoves.b.length * 1.15 + attackState.b.counts.size * 0.34,
  };
}

function centerControlScores(
  occupancy: Map<Square, BoardPiece>,
  attackState: Record<Color, AttackState>,
) {
  const scores = createSideValues(18);

  for (const color of ["w", "b"] as const) {
    for (const square of CORE_CENTER) {
      const occupant = occupancy.get(square);

      if (occupant?.color === color) {
        scores[color] += occupant.type === "p" ? 9 : 6;
      }

      scores[color] += (attackState[color].counts.get(square) ?? 0) * 2.15;
    }

    for (const square of EXTENDED_CENTER) {
      const occupant = occupancy.get(square);

      if (occupant?.color === color) {
        scores[color] += occupant.type === "p" ? 3 : 2;
      }

      scores[color] += (attackState[color].counts.get(square) ?? 0) * 0.82;
    }
  }

  return scores;
}

function developmentScores(
  pieces: BoardPiece[],
  pawns: Record<Color, BoardPiece[]>,
  occupancy: Map<Square, BoardPiece>,
) {
  const scores = createSideValues(10);

  for (const color of ["w", "b"] as const) {
    const sidePieces = pieces.filter((piece) => piece.color === color);
    const king = sidePieces.find((piece) => piece.type === "k");
    const developedMinors = sidePieces.filter(
      (piece) => (piece.type === "n" || piece.type === "b") && !HOME_MINOR_SQUARES[color].has(piece.square),
    ).length;
    const queen = sidePieces.find((piece) => piece.type === "q");
    const centralPawnsMoved = ["d", "e"].filter((file) => {
      const homeSquare = `${file}${color === "w" ? 2 : 7}` as Square;
      return !pawns[color].some((pawn) => pawn.square === homeSquare);
    }).length;

    scores[color] += developedMinors * 6;
    scores[color] += centralPawnsMoved * 2.5;

    if (isCastled(king)) {
      scores[color] += 12;
    }

    if (rooksConnected(color, pieces, occupancy)) {
      scores[color] += 8;
    }

    if (queen && queen.square !== HOME_QUEEN_SQUARE[color] && developedMinors < 2) {
      scores[color] -= 6;
    }

    if (king && king.square !== HOME_KING_SQUARE[color] && !isCastled(king)) {
      scores[color] -= 4;
    }
  }

  return scores;
}

function spaceScores(
  pieces: BoardPiece[],
  attackState: Record<Color, AttackState>,
) {
  const scores = createSideValues(14);

  for (const color of ["w", "b"] as const) {
    const sidePieces = pieces.filter((piece) => piece.color === color);

    for (const piece of sidePieces) {
      if (!isEnemyHalf(piece, color)) {
        continue;
      }

      scores[color] += piece.type === "p" ? 4.4 : 2.8;
    }

    for (const square of attackState[color].counts.keys()) {
      const rank = Number(square[1]) - 1;
      const inEnemyHalf = color === "w" ? rank >= 4 : rank <= 3;

      if (inEnemyHalf) {
        scores[color] += 0.45;
      }
    }
  }

  return scores;
}

function passedPawnScores(
  pawns: Record<Color, BoardPiece[]>,
  occupancy: Map<Square, BoardPiece>,
) {
  const scores = createSideValues(5);

  for (const color of ["w", "b"] as const) {
    const enemy = opposite(color);

    for (const pawn of pawns[color]) {
      if (!isPassedPawn(pawn, pawns[enemy])) {
        continue;
      }

      const progress = color === "w" ? pawn.rank : 7 - pawn.rank;
      scores[color] += 10 + progress * 2.6 + (isPawnProtected(pawn, occupancy) ? 4 : 0);
    }
  }

  return scores;
}

function initiativeScores(
  game: Chess,
  legalMoves: Record<Color, Move[]>,
  attackState: Record<Color, AttackState>,
  pieces: BoardPiece[],
) {
  const scores = createSideValues(10);
  const checks = createSideValues();
  const captures = createSideValues();

  for (const color of ["w", "b"] as const) {
    const { checks: checkCount, captures: captureCount } = forcingMoveCounts(
      legalMoves[color],
    );
    const enemyKing = pieces.find(
      (piece) => piece.color === opposite(color) && piece.type === "k",
    );
    const pressure = kingZone(enemyKing).reduce(
      (total, square) => total + (attackState[color].counts.get(square) ?? 0),
      0,
    );

    checks[color] = checkCount;
    captures[color] = captureCount;

    scores[color] += checkCount * 3.6 + captureCount * 1.6 + pressure * 1.55;

    if (game.turn() === color) {
      scores[color] += 4;
    }

    if (game.isCheck() && game.turn() !== color) {
      scores[color] += 8;
    }
  }

  return { scores, checks, captures };
}

function combineScores(
  source: Record<AnalysisAspectId, SideValues>,
  weights: PhaseWeights,
) {
  const totals = createSideValues();

  for (const id of Object.keys(weights) as AnalysisAspectId[]) {
    totals.w += source[id].w * weights[id];
    totals.b += source[id].b * weights[id];
  }

  return totals;
}

function mateOddsScores(
  game: Chess,
  kingSafety: SideValues,
  initiative: {
    scores: SideValues;
    checks: SideValues;
    captures: SideValues;
  },
  pieces: BoardPiece[],
) {
  if (game.isCheckmate()) {
    return game.turn() === "w" ? { w: 0, b: 100 } : { w: 100, b: 0 };
  }

  const scores = createSideValues();

  for (const color of ["w", "b"] as const) {
    const enemy = opposite(color);
    const queens = countPieceType(pieces, color, "q");
    const rooks = countPieceType(pieces, color, "r");

    scores[color] =
      initiative.scores[color] * 0.48 +
      Math.max(0, 68 - kingSafety[enemy]) * 0.88 +
      initiative.checks[color] * 5 +
      initiative.captures[color] * 1.5 +
      queens * 8 +
      rooks * 3.2 +
      (game.isCheck() && game.turn() !== color ? 12 : 0);
  }

  return scores;
}

function percentFromDiff(diff: number, scale: number) {
  const whitePercent = 50 + (Math.atan(diff / scale) * 100) / Math.PI;
  const rounded = Math.round(Math.max(0, Math.min(100, whitePercent)));
  return {
    white: rounded,
    black: 100 - rounded,
  };
}

function leaderFromPercents(whitePercent: number, blackPercent: number) {
  if (Math.abs(whitePercent - blackPercent) <= 1) {
    return "equal";
  }

  return whitePercent > blackPercent ? "w" : "b";
}

function buildMetric(
  id: AnalysisAspectId | OverviewMetricId,
  label: string,
  description: string,
  scale: number,
  scores: SideValues,
): AnalysisMetric {
  const { white, black } = percentFromDiff(scores.w - scores.b, scale);

  return {
    id,
    label,
    description,
    whitePercent: white,
    blackPercent: black,
    leader: leaderFromPercents(white, black),
  };
}

function buildLeadSummary(aspects: AnalysisMetric[]) {
  const sorted = [...aspects]
    .map((metric) => ({
      ...metric,
      intensity: Math.abs(metric.whitePercent - 50),
    }))
    .sort((left, right) => right.intensity - left.intensity);
  const primary = sorted[0];
  const secondary = sorted[1];

  if (!primary || primary.leader === "equal") {
    return "Balanced field across the main positional axes.";
  }

  const leader = primary.leader === "w" ? "White" : "Black";
  const topics = [primary.label.toLowerCase()];

  if (secondary && secondary.leader === primary.leader) {
    topics.push(secondary.label.toLowerCase());
  }

  return `${leader} pulls through ${topics.join(" and ")}.`;
}

export function analyzePosition(game: Chess): PositionAnalysis {
  const pieces = buildPieces(game);
  const occupancy = occupancyMap(pieces);
  const phase = detectPhase(pieces);
  const attackState = buildAttackState(pieces, occupancy);
  const legalMoves = legalMovesByColor(game);
  const pawns: Record<Color, BoardPiece[]> = {
    w: pieces.filter((piece) => piece.color === "w" && piece.type === "p"),
    b: pieces.filter((piece) => piece.color === "b" && piece.type === "p"),
  };
  const pawnFiles: Record<Color, number[]> = {
    w: Array.from({ length: 8 }, (_, file) => pawns.w.filter((pawn) => pawn.file === file).length),
    b: Array.from({ length: 8 }, (_, file) => pawns.b.filter((pawn) => pawn.file === file).length),
  };

  const aspectScores: Record<AnalysisAspectId, SideValues> = {
    material: materialScores(pieces),
    kingSafety: kingSafetyScores(game, pieces, attackState, phase, occupancy),
    pieceActivity: pieceActivityScores(pieces, attackState, pawnFiles, phase),
    pawnStructure: pawnStructureScores(pawns, occupancy),
    mobility: mobilityScores(legalMoves, attackState),
    centerControl: centerControlScores(occupancy, attackState),
    development: developmentScores(pieces, pawns, occupancy),
    space: spaceScores(pieces, attackState),
    passedPawns: passedPawnScores(pawns, occupancy),
    initiative: createSideValues(),
  };
  const initiativeBundle = initiativeScores(game, legalMoves, attackState, pieces);
  aspectScores.initiative = initiativeBundle.scores;

  const aspects = ASPECT_META.map((meta) =>
    buildMetric(meta.id, meta.label, meta.description, meta.scale, aspectScores[meta.id]),
  );
  const qualityScores = combineScores(aspectScores, QUALITY_WEIGHTS[phase]);
  const positionScores = combineScores(aspectScores, POSITION_WEIGHTS[phase]);
  const mateOdds = mateOddsScores(
    game,
    aspectScores.kingSafety,
    initiativeBundle,
    pieces,
  );
  const overview = OVERVIEW_META.map((meta) => {
    const source =
      meta.id === "quality"
        ? qualityScores
        : meta.id === "position"
          ? positionScores
          : mateOdds;

    return buildMetric(meta.id, meta.label, meta.description, meta.scale, source);
  });

  return {
    phase,
    leadSummary: buildLeadSummary(aspects),
    overview,
    aspects,
  };
}
