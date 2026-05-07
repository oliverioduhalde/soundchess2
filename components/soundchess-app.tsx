"use client";

import { startTransition, useEffect, useMemo, useRef, useState } from "react";
import { Chess, type Color, type Move, type PieceSymbol, type Square } from "chess.js";

import AnalysisPanel from "@/components/analysis-panel";
import ModeDial from "@/components/mode-dial";
import {
  type ActionEvent,
  buildLivePieces,
} from "@/lib/soundchess/board-state";
import { analyzePosition } from "@/lib/soundchess/analysis";
import { SoundChessAudioEngine } from "@/lib/soundchess/audio-engine";
import {
  FUNDAMENTAL_OPTIONS,
  getSelectedCorpus,
  getSelectedFamily,
  getSelectedVariant,
  MODE_LIBRARY,
  REGISTER_OPTIONS,
  RELATION_OPTIONS,
  type ActiveModeSelection,
  type RelationMode,
} from "@/lib/soundchess/modes";
import RoomHud from "@/components/room-hud";
import type { OnlineRoomSurface } from "@/hooks/useOnlineRoom";

const FILES = ["a", "b", "c", "d", "e", "f", "g", "h"] as const;
const RANKS = [8, 7, 6, 5, 4, 3, 2, 1] as const;

type Orientation = "white" | "black";
type MoveEdge = {
  from: Square;
  to: Square;
};

type PendingAction =
  | {
      kind: "move";
      from: Square;
      to: Square;
      color: Color;
      capture: boolean;
      check: boolean;
      checkmate: boolean;
    }
  | {
      kind: "undo" | "reset";
    }
  | {
      kind: "mode-change";
      label: string;
    };

function buildSettingsSignature(parts: {
  variantId: string;
  relationMode: RelationMode;
  fundamentalId: string;
  registerId: string;
}) {
  return [
    parts.variantId,
    parts.relationMode,
    parts.fundamentalId,
    parts.registerId,
  ].join(":");
}

function cloneGame(source: Chess) {
  const next = new Chess();
  const pgn = source.pgn();

  if (pgn) {
    next.loadPgn(pgn);
  }

  return next;
}

function buildBoardSquares(orientation: Orientation) {
  const files = orientation === "white" ? [...FILES] : [...FILES].reverse();
  const ranks = orientation === "white" ? [...RANKS] : [...RANKS].reverse();

  return ranks.flatMap((rank) => files.map((file) => `${file}${rank}` as Square));
}

function pieceTone(color: Color) {
  return color === "w" ? "white" : "black";
}

function readableTurn(color: Color) {
  return color === "w" ? "White" : "Black";
}

function readableStatus(game: Chess) {
  if (game.isCheckmate()) {
    return `${readableTurn(game.turn())} is checkmated`;
  }

  if (game.isStalemate()) {
    return "Stalemate";
  }

  if (game.isThreefoldRepetition()) {
    return "Draw by repetition";
  }

  if (game.isInsufficientMaterial()) {
    return "Draw by insufficient material";
  }

  if (game.isDraw()) {
    return "Draw";
  }

  if (game.isCheck()) {
    return `${readableTurn(game.turn())} to move, check`;
  }

  return `${readableTurn(game.turn())} to move`;
}

function splitMoves(history: string[]) {
  const rows: Array<{ move: number; white: string; black: string }> = [];

  for (let index = 0; index < history.length; index += 2) {
    rows.push({
      move: index / 2 + 1,
      white: history[index] ?? "",
      black: history[index + 1] ?? "",
    });
  }

  return rows.slice(-10);
}

function PieceGlyph({
  symbol,
  color,
}: {
  symbol: PieceSymbol;
  color: Color;
}) {
  const fill =
    color === "w" ? "rgba(164, 255, 187, 0.14)" : "rgba(16, 58, 28, 0.82)";
  const stroke =
    color === "w" ? "rgba(176, 255, 196, 0.96)" : "rgba(94, 230, 128, 0.88)";
  const common = {
    fill,
    stroke,
    strokeWidth: 2.4,
    strokeLinejoin: "round" as const,
    strokeLinecap: "round" as const,
  };

  return (
    <svg className="piece-svg" viewBox="0 0 64 64" role="img" aria-hidden="true">
      {symbol === "p" && (
        <>
          <circle cx="32" cy="18" r="8" {...common} />
          <path d="M24 47c1.6-9.4 7.4-14.4 8-14.4S38.4 37.6 40 47" {...common} />
          <path d="M20 48h24" {...common} fill="none" />
          <path d="M17 53h30" {...common} fill="none" />
        </>
      )}
      {symbol === "r" && (
        <>
          <path d="M18 18h28v8H18z" {...common} />
          <path d="M22 12h5v6h-5zM30 12h5v6h-5zM38 12h5v6h-5z" {...common} />
          <path d="M22 26h20l3 20H19z" {...common} />
          <path d="M18 53h28" {...common} fill="none" />
        </>
      )}
      {symbol === "n" && (
        <>
          <path
            d="M22 49c6-2.2 11.8-4.2 17.6-4.2 2.4 0 4.5.4 6.4 1.2-1.8-7.5-5.2-12.8-10.2-15.6l4-7.6-6.5-9.8L22.4 21l6.4 6.1-8.2 10.6z"
            {...common}
          />
          <circle cx="37.5" cy="21" r="1.6" fill={stroke} />
          <path d="M18 53h30" {...common} fill="none" />
        </>
      )}
      {symbol === "b" && (
        <>
          <path
            d="M32 12c6.8 5.2 10.2 11.5 10.2 19S38.8 45 32 50.4C25.2 45 21.8 38.5 21.8 31S25.2 17.2 32 12Z"
            {...common}
          />
          <path d="M28 23 36 15" {...common} fill="none" />
          <path d="M18 53h28" {...common} fill="none" />
        </>
      )}
      {symbol === "q" && (
        <>
          <circle cx="18" cy="15" r="3.5" {...common} />
          <circle cx="32" cy="11.5" r="3.5" {...common} />
          <circle cx="46" cy="15" r="3.5" {...common} />
          <path d="M18 19h28l-4.5 28h-19z" {...common} />
          <path d="M23 27h18" {...common} fill="none" />
          <path d="M17 53h30" {...common} fill="none" />
        </>
      )}
      {symbol === "k" && (
        <>
          <path d="M32 10v10M27 15h10" {...common} fill="none" />
          <path d="M22 22h20l-2.6 25H24.6z" {...common} />
          <path d="M24.5 29h15" {...common} fill="none" />
          <path d="M18 53h28" {...common} fill="none" />
        </>
      )}
    </svg>
  );
}

function buildAction(move: Move, nextGame: Chess): PendingAction {
  return {
    kind: "move",
    from: move.from,
    to: move.to,
    color: move.color,
    capture: move.isCapture(),
    check: nextGame.isCheck(),
    checkmate: nextGame.isCheckmate(),
  };
}

export default function SoundChessApp({
  online,
  onPlayOnline,
}: {
  online?: OnlineRoomSurface;
  onPlayOnline?: () => void;
}) {
  const [game, setGame] = useState(() => new Chess());
  const [selectedSquare, setSelectedSquare] = useState<Square | null>(null);
  const [legalTargets, setLegalTargets] = useState<Square[]>([]);
  const [orientation, setOrientation] = useState<Orientation>("white");
  const [lastMove, setLastMove] = useState<MoveEdge | null>(null);
  const [modeSelection, setModeSelection] = useState<ActiveModeSelection>({
    corpusIndex: 5,
    familyIndex: 0,
    variantIndex: 0,
  });
  const [relationMode, setRelationMode] = useState<RelationMode>("mirror");
  const [fundamentalIndex, setFundamentalIndex] = useState(0);
  const [registerIndex, setRegisterIndex] = useState(2);
  const [masterVolume, setMasterVolume] = useState(0.72);
  const [droneVolume, setDroneVolume] = useState(0.7);
  const [phraseVolume, setPhraseVolume] = useState(0.7);
  const [audioReady, setAudioReady] = useState(false);
  const [lastAction, setLastAction] = useState<ActionEvent | null>(null);

  const actionSerialRef = useRef(0);
  const engineRef = useRef<SoundChessAudioEngine | null>(null);
  const settingsSignatureRef = useRef<string | null>(null);
  const applyMoveRef = useRef<(from: Square, to: Square, broadcast: boolean) => void>(() => {});

  const isOnline = !!(online?.myColor);
  const boardLocked =
    isOnline &&
    (game.turn() !== online!.myColor || online!.roomPhase !== "active");

  const selectedCorpus = useMemo(
    () => getSelectedCorpus(modeSelection),
    [modeSelection],
  );
  const selectedFamily = useMemo(
    () => getSelectedFamily(modeSelection),
    [modeSelection],
  );
  const selectedVariant = useMemo(
    () => getSelectedVariant(modeSelection),
    [modeSelection],
  );
  const squares = useMemo(
    () => buildBoardSquares(orientation),
    [orientation],
  );
  const moves = useMemo(() => game.history(), [game]);
  const livePieces = useMemo(() => buildLivePieces(game), [game]);
  const analysis = useMemo(() => analyzePosition(game), [game]);
  const status = readableStatus(game);
  const activeRelation = RELATION_OPTIONS.find(
    (option) => option.id === relationMode,
  );

  const soundSettings = useMemo(
    () => ({
      variant: selectedVariant,
      relation: relationMode,
      fundamental: FUNDAMENTAL_OPTIONS[fundamentalIndex],
      register: REGISTER_OPTIONS[registerIndex],
      masterVolume,
      droneVolume,
      phraseVolume,
    }),
    [
      droneVolume,
      fundamentalIndex,
      masterVolume,
      phraseVolume,
      registerIndex,
      relationMode,
      selectedVariant,
    ],
  );
  const soundSettingsSignature = useMemo(
    () =>
      buildSettingsSignature({
        variantId: selectedVariant.id,
        relationMode,
        fundamentalId: FUNDAMENTAL_OPTIONS[fundamentalIndex].id,
        registerId: REGISTER_OPTIONS[registerIndex].id,
    }),
    [fundamentalIndex, registerIndex, relationMode, selectedVariant.id],
  );

  const registerAction = (action: PendingAction) => {
    actionSerialRef.current += 1;
    setLastAction({
      ...action,
      serial: actionSerialRef.current,
    });
  };

  useEffect(() => {
    return () => {
      engineRef.current?.dispose();
    };
  }, []);

  useEffect(() => {
    if (!audioReady || !engineRef.current) {
      return;
    }

    engineRef.current.sync(livePieces, soundSettings);
  }, [audioReady, livePieces, soundSettings]);

  useEffect(() => {
    if (!audioReady) {
      settingsSignatureRef.current = soundSettingsSignature;
      return;
    }

    if (!settingsSignatureRef.current) {
      settingsSignatureRef.current = soundSettingsSignature;
      return;
    }

    if (settingsSignatureRef.current === soundSettingsSignature) {
      return;
    }

    settingsSignatureRef.current = soundSettingsSignature;
    registerAction({ kind: "mode-change", label: selectedVariant.name });
  }, [audioReady, selectedVariant.name, soundSettingsSignature]);

  useEffect(() => {
    if (!audioReady || !engineRef.current || !lastAction) {
      return;
    }

    engineRef.current.performAction(lastAction, livePieces, analysis);
  }, [audioReady, lastAction, livePieces]);

  // Keep applyMoveRef current every render to avoid stale closures in remote handlers
  useEffect(() => { applyMoveRef.current = applyMove; });

  // Auto-flip board to match assigned color in online mode
  useEffect(() => {
    if (online?.myColor) {
      setOrientation(online.myColor === "w" ? "white" : "black");
    }
  }, [online?.myColor]);

  // Apply remote moves from opponent (no broadcast, use ref to avoid stale closure)
  useEffect(() => {
    if (!online) return;
    return online.onRemoteMove((from, to) => {
      applyMoveRef.current(from, to, false);
    });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [online]);

  // Rebuild game from full history on reconnect sync
  useEffect(() => {
    if (!online) return;
    return online.onRemoteSync((moveHistory) => {
      const rebuilt = new Chess();
      for (const san of moveHistory) {
        rebuilt.move(san);
      }
      startTransition(() => {
        const history = rebuilt.history({ verbose: true });
        const last = history.at(-1);
        setGame(rebuilt);
        setLastMove(last ? { from: last.from as Square, to: last.to as Square } : null);
        clearSelection();
        registerAction({ kind: "reset" });
      });
    });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [online]);

  // Apply remote reset
  useEffect(() => {
    if (!online) return;
    return online.onRemoteReset(() => {
      startTransition(() => {
        setGame(new Chess());
        setLastMove(null);
        clearSelection();
        registerAction({ kind: "reset" });
      });
    });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [online]);

  const clearSelection = () => {
    setSelectedSquare(null);
    setLegalTargets([]);
  };

  const selectSquare = (square: Square) => {
    const nextMoves = game.moves({ square, verbose: true });

    if (!nextMoves.length) {
      clearSelection();
      return;
    }

    setSelectedSquare(square);
    setLegalTargets(nextMoves.map((move) => move.to as Square));
  };

  const applyMove = (from: Square, to: Square, broadcast: boolean) => {
    const next = cloneGame(game);
    const move = next.move({ from, to, promotion: "q" });

    if (!move) {
      return;
    }

    if (broadcast && online?.myColor) {
      online.broadcastMove(from, to, next.fen(), next.history());
    }

    startTransition(() => {
      setGame(next);
      setLastMove({ from: move.from as Square, to: move.to as Square });
      clearSelection();
      registerAction(buildAction(move, next));
    });
  };

  const commitMove = (from: Square, to: Square) => applyMove(from, to, true);

  const handleSquarePress = (square: Square) => {
    if (boardLocked) return;

    if (selectedSquare === square) {
      clearSelection();
      return;
    }

    if (selectedSquare && legalTargets.includes(square)) {
      commitMove(selectedSquare, square);
      return;
    }

    const piece = game.get(square);

    if (!piece || piece.color !== game.turn()) {
      clearSelection();
      return;
    }

    selectSquare(square);
  };

  const resetGame = () => {
    online?.broadcastReset();
    startTransition(() => {
      setGame(new Chess());
      setLastMove(null);
      clearSelection();
      registerAction({ kind: "reset" });
    });
  };

  const undoMove = () => {
    const next = cloneGame(game);
    const undone = next.undo();

    if (!undone) {
      return;
    }

    const previousMove = next.history({ verbose: true }).at(-1);

    startTransition(() => {
      setGame(next);
      setLastMove(
        previousMove
          ? {
              from: previousMove.from as Square,
              to: previousMove.to as Square,
            }
          : null,
      );
      clearSelection();
      registerAction({ kind: "undo" });
    });
  };

  const armAudio = async () => {
    if (!engineRef.current) {
      engineRef.current = new SoundChessAudioEngine(soundSettings);
    }

    await engineRef.current.arm();
    engineRef.current.sync(livePieces, soundSettings);
    settingsSignatureRef.current = soundSettingsSignature;
    setAudioReady(true);
  };

  return (
    <main className="soundchess-shell">
      <div className="console-layout">
        <aside className="console-column">
          <section className="hud-panel hero-panel">
            <p className="eyebrow">Signal / Prototype 03</p>
            <h1 className="title glitch" data-text="SoundChess">
              SoundChess
            </h1>
            <p className="copy">
              Every live piece sustains a drone voice. The board distributes
              space, pressure, and modulation across a phosphor field that thins
              as captures erase the orchestra.
            </p>
          </section>

          <section className="hud-panel">
            <p className="eyebrow">Audio Engine</p>
            <p className="status">
              <strong>{audioReady ? "Engine Live" : "Standby"}</strong>
              <span>
                {audioReady
                  ? `${livePieces.length} active voices / limiter engaged`
                  : "Arm audio to hear the full 32-piece drone field."}
              </span>
            </p>
            <div className="controls">
              <button className="control-button primary" type="button" onClick={armAudio}>
                {audioReady ? "Re-arm Audio" : "Arm Audio"}
              </button>
              {onPlayOnline && (
                <button className="control-button" type="button" onClick={onPlayOnline}>
                  Jugar Online
                </button>
              )}
            </div>
          </section>

          <section className="hud-panel">
            <p className="eyebrow">Modal Matrix</p>
            <ModeDial
              corpus={selectedCorpus}
              family={selectedFamily}
              variant={selectedVariant}
              corpusOptions={MODE_LIBRARY}
              familyOptions={selectedCorpus.families}
              variantOptions={selectedFamily.variants}
              corpusIndex={modeSelection.corpusIndex}
              familyIndex={modeSelection.familyIndex}
              variantIndex={modeSelection.variantIndex}
              onCorpusChange={(index) =>
                setModeSelection({
                  corpusIndex: index,
                  familyIndex: 0,
                  variantIndex: 0,
                })
              }
              onFamilyChange={(index) =>
                setModeSelection((current) => ({
                  corpusIndex: current.corpusIndex,
                  familyIndex: index,
                  variantIndex: 0,
                }))
              }
              onVariantChange={(index) =>
                setModeSelection((current) => ({
                  ...current,
                  variantIndex: index,
                }))
              }
            />
          </section>
        </aside>

        <section className="board-stage">
          <div className="board-stage-heading">
            <p className="signature">
              {selectedCorpus.name} / {selectedFamily.name}
            </p>
            <p className="stage-mode">{selectedVariant.name}</p>
            <p className="stage-copy">
              {activeRelation?.name} relation, {FUNDAMENTAL_OPTIONS[fundamentalIndex].name}{" "}
              fundamental, {REGISTER_OPTIONS[registerIndex].name.toLowerCase()} register.
            </p>
          </div>

          <div className={["board-wrap", boardLocked ? "locked" : "", online?.roomPhase === "waiting" ? "waiting" : ""].filter(Boolean).join(" ")}>
            <section className="board" aria-label="SoundChess board">
              {squares.map((square) => {
                const piece = game.get(square);
                const file = square[0];
                const rank = square[1];
                const boardFileIndex = FILES.indexOf(file as (typeof FILES)[number]);
                const boardRankIndex = RANKS.indexOf(
                  Number(rank) as (typeof RANKS)[number],
                );
                const isDark = (boardFileIndex + boardRankIndex) % 2 === 1;
                const isSelected = selectedSquare === square;
                const isLegal = legalTargets.includes(square);
                const isLastMove =
                  lastMove?.from === square || lastMove?.to === square;

                return (
                  <button
                    key={square}
                    type="button"
                    className={[
                      "square",
                      isDark ? "dark" : "light",
                      isSelected ? "selected" : "",
                      isLegal ? "legal" : "",
                      isLastMove ? "last-move" : "",
                    ]
                      .filter(Boolean)
                      .join(" ")}
                    onClick={() => handleSquarePress(square)}
                    aria-label={`${square}${piece ? ` ${piece.color} ${piece.type}` : ""}`}
                  >
                    {piece && (
                      <span className={`piece ${pieceTone(piece.color)}`}>
                        <PieceGlyph symbol={piece.type} color={piece.color} />
                      </span>
                    )}
                  </button>
                );
              })}
            </section>
          </div>

          <div className="board-stage-footer">
            <p className="signature">Voices active: {livePieces.length} / 32</p>
            <p className="signature">
              Panning follows board geometry even when the board flips.
            </p>
          </div>
        </section>

        <aside className="console-column">
          {online?.roomId && (
            <RoomHud
              roomId={online.roomId}
              myColor={online.myColor}
              roomPhase={online.roomPhase}
              opponentConnected={online.opponentConnected}
            />
          )}

          <section className="hud-panel">
            <p className="eyebrow">Transport</p>
            <p className="status">
              <strong>Match State</strong>
              <span>{status}</span>
            </p>
            <div className="controls">
              {!isOnline && (
                <button className="control-button" type="button" onClick={undoMove}>
                  Undo
                </button>
              )}
              <button className="control-button" type="button" onClick={resetGame}>
                Reset
              </button>
              <button
                className="control-button"
                type="button"
                onClick={() =>
                  setOrientation((current) =>
                    current === "white" ? "black" : "white",
                  )
                }
              >
                Flip Board
              </button>
            </div>
          </section>

          <AnalysisPanel analysis={analysis} />

          <section className="hud-panel">
            <p className="eyebrow">Fundamental</p>
            <div className="chip-grid">
              {FUNDAMENTAL_OPTIONS.map((option, index) => (
                <button
                  key={option.id}
                  type="button"
                  className={`chip ${fundamentalIndex === index ? "active" : ""}`}
                  onClick={() => setFundamentalIndex(index)}
                >
                  {option.name}
                </button>
              ))}
            </div>

            <p className="eyebrow section-gap">Register</p>
            <div className="chip-row">
              {REGISTER_OPTIONS.map((option, index) => (
                <button
                  key={option.id}
                  type="button"
                  className={`chip ${registerIndex === index ? "active" : ""}`}
                  onClick={() => setRegisterIndex(index)}
                >
                  {option.name}
                </button>
              ))}
            </div>
            <p className="control-copy">
              {REGISTER_OPTIONS[registerIndex].description}
            </p>

            <p className="eyebrow section-gap">White / Black Relation</p>
            <div className="chip-row">
              {RELATION_OPTIONS.map((option) => (
                <button
                  key={option.id}
                  type="button"
                  className={`chip ${relationMode === option.id ? "active" : ""}`}
                  onClick={() => setRelationMode(option.id)}
                >
                  {option.name}
                </button>
              ))}
            </div>
            <p className="control-copy">{activeRelation?.description}</p>

            <div className="slider-control">
              <div className="slider-label-row">
                <p className="eyebrow">Master Volume</p>
                <strong>{Math.round(masterVolume * 100)}%</strong>
              </div>
              <input
                type="range"
                min="0"
                max="100"
                value={Math.round(masterVolume * 100)}
                onChange={(event) =>
                  setMasterVolume(Number(event.target.value) / 100)
                }
              />
            </div>

            <div className="slider-control">
              <div className="slider-label-row">
                <p className="eyebrow">Drone</p>
                <strong>{Math.round(droneVolume * 100)}%</strong>
              </div>
              <input
                type="range"
                min="0"
                max="100"
                value={Math.round(droneVolume * 100)}
                onChange={(event) =>
                  setDroneVolume(Number(event.target.value) / 100)
                }
              />
            </div>

            <div className="slider-control">
              <div className="slider-label-row">
                <p className="eyebrow">Melodía</p>
                <strong>{Math.round(phraseVolume * 100)}%</strong>
              </div>
              <input
                type="range"
                min="0"
                max="100"
                value={Math.round(phraseVolume * 100)}
                onChange={(event) =>
                  setPhraseVolume(Number(event.target.value) / 100)
                }
              />
            </div>
          </section>

          <section className="hud-panel">
            <p className="eyebrow">Recent Notation</p>
            <ul className="move-list">
              {splitMoves(moves).map((entry) => (
                <li key={entry.move}>
                  <span>{entry.move}.</span>
                  <strong>{entry.white || "-"}</strong>
                  <strong>{entry.black || "-"}</strong>
                </li>
              ))}
            </ul>
            <p className="signature">
              {selectedVariant.name} / {activeRelation?.name}
            </p>
          </section>
        </aside>
      </div>
    </main>
  );
}
