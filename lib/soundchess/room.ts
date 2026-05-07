import type { Color, Square } from "chess.js";

export type RoomPhase = "waiting" | "active" | "finished";

export type RoomMessage =
  | { type: "join"; color: Color | null; sessionId: string }
  | { type: "move"; from: Square; to: Square; fen: string; moveSerial: number }
  | { type: "sync"; fen: string; moveHistory: string[]; moveSerial: number }
  | { type: "reset"; sessionId: string }
  | { type: "resign"; color: Color }
  | { type: "ping"; sessionId: string }
  | { type: "pong"; sessionId: string };

export function generateRoomId(): string {
  const chars = "abcdefghijklmnopqrstuvwxyz0123456789";
  return Array.from({ length: 6 }, () =>
    chars[Math.floor(Math.random() * chars.length)]
  ).join("");
}

/** Deterministic color assignment: lexicographically smaller sessionId gets white. */
export function resolveColors(
  myId: string,
  opponentId: string
): { mine: Color; theirs: Color } {
  const mine: Color = myId < opponentId ? "w" : "b";
  return { mine, theirs: mine === "w" ? "b" : "w" };
}
