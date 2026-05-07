"use client";

import type { Color } from "chess.js";
import type { RoomPhase } from "@/lib/soundchess/room";

type Props = {
  roomId: string;
  myColor: Color | null;
  roomPhase: RoomPhase;
  opponentConnected: boolean;
};

export default function RoomHud({ roomId, myColor, roomPhase, opponentConnected }: Props) {
  const url = typeof window !== "undefined"
    ? `${window.location.origin}/room/${roomId}`
    : "";

  const copyLink = () => {
    navigator.clipboard.writeText(url).catch(() => {});
  };

  const colorLabel = myColor === "w" ? "Blancas" : myColor === "b" ? "Negras" : "—";

  return (
    <section className="hud-panel room-hud">
      <p className="eyebrow">Sala Online</p>

      <p className="status">
        <strong>
          {roomPhase === "waiting"
            ? "Esperando oponente…"
            : opponentConnected
            ? "Conectado"
            : "Oponente desconectado"}
        </strong>
        {myColor && (
          <span className={`color-pill ${myColor}`}>Jugás con {colorLabel}</span>
        )}
      </p>

      <div className="controls">
        <span className="room-code">{roomId}</span>
        <button className="control-button" type="button" onClick={copyLink}>
          Copiar link
        </button>
      </div>
    </section>
  );
}
