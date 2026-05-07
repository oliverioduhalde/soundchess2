import { Chess, Move, type Color, type PieceSymbol, type Square } from "chess.js";

import { PIECE_FAMILY_DEGREES } from "@/lib/soundchess/modes";

const FILES = ["a", "b", "c", "d", "e", "f", "g", "h"] as const;

export type LivePiece = {
  id: string;
  color: Color;
  type: PieceSymbol;
  square: Square;
  originSquare: Square;
  originFileIndex: number;
  degree: number;
  registerBias: number;
  seed: number;
};

const INITIAL_LAYOUT: Array<{
  id: string;
  color: Color;
  type: PieceSymbol;
  square: Square;
}> = [
  { id: "w-r-a", color: "w", type: "r", square: "a1" },
  { id: "w-n-b", color: "w", type: "n", square: "b1" },
  { id: "w-b-c", color: "w", type: "b", square: "c1" },
  { id: "w-q", color: "w", type: "q", square: "d1" },
  { id: "w-k", color: "w", type: "k", square: "e1" },
  { id: "w-b-f", color: "w", type: "b", square: "f1" },
  { id: "w-n-g", color: "w", type: "n", square: "g1" },
  { id: "w-r-h", color: "w", type: "r", square: "h1" },
  { id: "w-p-a", color: "w", type: "p", square: "a2" },
  { id: "w-p-b", color: "w", type: "p", square: "b2" },
  { id: "w-p-c", color: "w", type: "p", square: "c2" },
  { id: "w-p-d", color: "w", type: "p", square: "d2" },
  { id: "w-p-e", color: "w", type: "p", square: "e2" },
  { id: "w-p-f", color: "w", type: "p", square: "f2" },
  { id: "w-p-g", color: "w", type: "p", square: "g2" },
  { id: "w-p-h", color: "w", type: "p", square: "h2" },
  { id: "b-r-a", color: "b", type: "r", square: "a8" },
  { id: "b-n-b", color: "b", type: "n", square: "b8" },
  { id: "b-b-c", color: "b", type: "b", square: "c8" },
  { id: "b-q", color: "b", type: "q", square: "d8" },
  { id: "b-k", color: "b", type: "k", square: "e8" },
  { id: "b-b-f", color: "b", type: "b", square: "f8" },
  { id: "b-n-g", color: "b", type: "n", square: "g8" },
  { id: "b-r-h", color: "b", type: "r", square: "h8" },
  { id: "b-p-a", color: "b", type: "p", square: "a7" },
  { id: "b-p-b", color: "b", type: "p", square: "b7" },
  { id: "b-p-c", color: "b", type: "p", square: "c7" },
  { id: "b-p-d", color: "b", type: "p", square: "d7" },
  { id: "b-p-e", color: "b", type: "p", square: "e7" },
  { id: "b-p-f", color: "b", type: "p", square: "f7" },
  { id: "b-p-g", color: "b", type: "p", square: "g7" },
  { id: "b-p-h", color: "b", type: "p", square: "h7" },
];

const REGISTER_BIAS: Record<PieceSymbol, number> = {
  k: -12,
  q: 7,
  r: -7,
  b: 5,
  n: 2,
  p: -5,
};

export type ActionEvent =
  | {
      serial: number;
      kind: "move";
      from: Square;
      to: Square;
      color: Color;
      capture: boolean;
      check: boolean;
      checkmate: boolean;
    }
  | {
      serial: number;
      kind: "undo" | "reset";
    }
  | {
      serial: number;
      kind: "mode-change";
      label: string;
    };

export function fileIndex(fileOrSquare: string) {
  return FILES.indexOf(fileOrSquare[0] as (typeof FILES)[number]);
}

export function squareToBoardPosition(square: Square) {
  const file = fileIndex(square);
  const rank = Number(square[1]) - 1;
  const normalizedX = file / 7;
  const normalizedY = rank / 7;
  const centerDistance =
    Math.hypot(file - 3.5, rank - 3.5) / Math.hypot(3.5, 3.5);

  return {
    file,
    rank,
    normalizedX,
    normalizedY,
    centerDistance,
    isDark: (file + rank) % 2 === 1,
  };
}

function initialDegree(type: PieceSymbol, originFileIndex: number) {
  const family = PIECE_FAMILY_DEGREES[type];
  const index = Math.min(family.length - 1, originFileIndex);

  return family[index];
}

function hashSeed(input: string) {
  let hash = 0;

  for (const character of input) {
    hash = (hash << 5) - hash + character.charCodeAt(0);
    hash |= 0;
  }

  return Math.abs(hash % 997);
}

function createInitialPieces() {
  return INITIAL_LAYOUT.map((piece) => {
    const originFileIndex = fileIndex(piece.square);

    return {
      ...piece,
      originSquare: piece.square,
      originFileIndex,
      degree: initialDegree(piece.type, originFileIndex),
      registerBias: REGISTER_BIAS[piece.type],
      seed: hashSeed(piece.id),
      alive: true,
    };
  });
}

function moveRookForCastle(
  squares: Map<Square, string>,
  move: Move,
  pieceMap: Map<string, ReturnType<typeof createInitialPieces>[number]>,
) {
  if (move.isKingsideCastle()) {
    const rookFrom = move.color === "w" ? "h1" : "h8";
    const rookTo = move.color === "w" ? "f1" : "f8";
    const rookId = squares.get(rookFrom as Square);

    if (rookId) {
      const rook = pieceMap.get(rookId);

      if (rook) {
        squares.delete(rookFrom as Square);
        rook.square = rookTo as Square;
        squares.set(rookTo as Square, rookId);
      }
    }
  }

  if (move.isQueensideCastle()) {
    const rookFrom = move.color === "w" ? "a1" : "a8";
    const rookTo = move.color === "w" ? "d1" : "d8";
    const rookId = squares.get(rookFrom as Square);

    if (rookId) {
      const rook = pieceMap.get(rookId);

      if (rook) {
        squares.delete(rookFrom as Square);
        rook.square = rookTo as Square;
        squares.set(rookTo as Square, rookId);
      }
    }
  }
}

function enPassantCaptureSquare(move: Move) {
  const rank = Number(move.to[1]) + (move.color === "w" ? -1 : 1);
  return `${move.to[0]}${rank}` as Square;
}

export function buildLivePieces(game: Chess): LivePiece[] {
  const pieces = createInitialPieces();
  const pieceMap = new Map(pieces.map((piece) => [piece.id, piece]));
  const squares = new Map<Square, string>(
    pieces.map((piece) => [piece.square, piece.id]),
  );

  for (const move of game.history({ verbose: true })) {
    const movingId = squares.get(move.from);

    if (!movingId) {
      continue;
    }

    if (move.isCapture()) {
      const capturedSquare = move.isEnPassant()
        ? enPassantCaptureSquare(move)
        : move.to;
      const capturedId = squares.get(capturedSquare);

      if (capturedId) {
        squares.delete(capturedSquare);
      }
    }

    const movingPiece = pieceMap.get(movingId);

    if (!movingPiece) {
      continue;
    }

    squares.delete(move.from);
    movingPiece.square = move.to;

    if (move.isPromotion() && move.promotion) {
      movingPiece.type = move.promotion;
      movingPiece.registerBias = REGISTER_BIAS[move.promotion];
    }

    squares.set(move.to, movingId);
    moveRookForCastle(squares, move, pieceMap);
  }

  return [...squares.entries()]
    .map(([, pieceId]) => pieceMap.get(pieceId))
    .filter((piece): piece is NonNullable<typeof piece> => Boolean(piece))
    .sort((left, right) => left.id.localeCompare(right.id))
    .map((piece) => ({
      id: piece.id,
      color: piece.color,
      type: piece.type,
      square: piece.square,
      originSquare: piece.originSquare,
      originFileIndex: piece.originFileIndex,
      degree: piece.degree,
      registerBias: piece.registerBias,
      seed: piece.seed,
    }));
}
