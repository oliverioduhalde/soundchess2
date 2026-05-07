"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Color, Square } from "chess.js";
import { supabase } from "@/lib/supabase/client";
import {
  resolveColors,
  type RoomMessage,
  type RoomPhase,
} from "@/lib/soundchess/room";

export type OnlineRoomSurface = {
  roomId: string;
  myColor: Color | null;
  roomPhase: RoomPhase;
  opponentConnected: boolean;
  onRemoteMove: (handler: (from: Square, to: Square) => void) => () => void;
  onRemoteSync: (handler: (moveHistory: string[]) => void) => () => void;
  onRemoteReset: (handler: () => void) => () => void;
  broadcastMove: (from: Square, to: Square, fen: string, moveHistory: string[]) => void;
  broadcastReset: () => void;
  broadcastSync: (fen: string, moveHistory: string[]) => void;
};

const NOOP_SURFACE: OnlineRoomSurface = {
  roomId: "",
  myColor: null,
  roomPhase: "active",
  opponentConnected: false,
  onRemoteMove: () => () => {},
  onRemoteSync: () => () => {},
  onRemoteReset: () => () => {},
  broadcastMove: () => {},
  broadcastReset: () => {},
  broadcastSync: () => {},
};

export function useOnlineRoom(roomId: string | null): OnlineRoomSurface {
  const sessionId = useMemo(() => crypto.randomUUID(), []);

  const [myColor, setMyColor] = useState<Color | null>(() => {
    if (!roomId || typeof window === "undefined") return null;
    return (sessionStorage.getItem(`sc2-${roomId}-color`) as Color) ?? null;
  });
  const [opponentConnected, setOpponentConnected] = useState(false);
  const [roomPhase, setRoomPhase] = useState<RoomPhase>("waiting");

  const channelRef = useRef<ReturnType<typeof supabase.channel> | null>(null);
  const moveSerialRef = useRef(0);
  const remoteMoveHandlerRef = useRef<((from: Square, to: Square) => void) | null>(null);
  const remoteSyncHandlerRef = useRef<((moveHistory: string[]) => void) | null>(null);
  const remoteResetHandlerRef = useRef<(() => void) | null>(null);
  const myColorRef = useRef<Color | null>(myColor);
  const pingTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const pongTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Keep ref in sync so channel handler always reads latest color
  useEffect(() => { myColorRef.current = myColor; }, [myColor]);

  const onRemoteMove = useCallback(
    (handler: (from: Square, to: Square) => void) => {
      remoteMoveHandlerRef.current = handler;
      return () => { remoteMoveHandlerRef.current = null; };
    },
    []
  );

  const onRemoteSync = useCallback(
    (handler: (moveHistory: string[]) => void) => {
      remoteSyncHandlerRef.current = handler;
      return () => { remoteSyncHandlerRef.current = null; };
    },
    []
  );

  const onRemoteReset = useCallback(
    (handler: () => void) => {
      remoteResetHandlerRef.current = handler;
      return () => { remoteResetHandlerRef.current = null; };
    },
    []
  );

  const send = useCallback((msg: RoomMessage) => {
    channelRef.current?.send({ type: "broadcast", event: "msg", payload: msg });
  }, []);

  const broadcastMove = useCallback(
    (from: Square, to: Square, fen: string, moveHistory: string[]) => {
      moveSerialRef.current += 1;
      send({ type: "move", from, to, fen, moveSerial: moveSerialRef.current });
      if (roomId) {
        sessionStorage.setItem(`sc2-${roomId}-history`, JSON.stringify(moveHistory));
      }
    },
    [send, roomId]
  );

  const broadcastReset = useCallback(() => {
    send({ type: "reset", sessionId });
    if (roomId) sessionStorage.removeItem(`sc2-${roomId}-history`);
  }, [send, sessionId, roomId]);

  const broadcastSync = useCallback(
    (fen: string, moveHistory: string[]) => {
      send({ type: "sync", fen, moveHistory, moveSerial: moveSerialRef.current });
    },
    [send]
  );

  useEffect(() => {
    if (!roomId) return;

    const channel = supabase.channel(`room:${roomId}`, {
      config: { broadcast: { self: false } },
    });
    channelRef.current = channel;

    channel.on("broadcast", { event: "msg" }, ({ payload }: { payload: RoomMessage }) => {
      switch (payload.type) {
        case "join": {
          const opId = payload.sessionId;
          if (opId === sessionId) break;

          setOpponentConnected(true);

          if (myColorRef.current === null) {
            // We are the second to join — assign colors
            const { mine } = resolveColors(sessionId, opId);
            myColorRef.current = mine;
            setMyColor(mine);
            sessionStorage.setItem(`sc2-${roomId}-color`, mine);
            send({ type: "join", color: mine, sessionId });
          } else {
            // We were already assigned — acknowledge and sync if needed
            send({ type: "join", color: myColorRef.current, sessionId });
            const storedHistory = sessionStorage.getItem(`sc2-${roomId}-history`);
            if (storedHistory) {
              const history: string[] = JSON.parse(storedHistory);
              if (history.length > 0) {
                send({ type: "sync", fen: "", moveHistory: history, moveSerial: moveSerialRef.current });
              }
            }
          }

          setRoomPhase("active");
          break;
        }

        case "move": {
          if (payload.moveSerial !== moveSerialRef.current + 1) {
            // Serial gap — request resync
            send({ type: "join", color: myColorRef.current, sessionId });
            break;
          }
          moveSerialRef.current = payload.moveSerial;
          remoteMoveHandlerRef.current?.(payload.from, payload.to);
          break;
        }

        case "sync": {
          moveSerialRef.current = payload.moveSerial;
          if (payload.moveHistory.length > 0) {
            remoteSyncHandlerRef.current?.(payload.moveHistory);
          }
          setRoomPhase("active");
          break;
        }

        case "reset": {
          moveSerialRef.current = 0;
          if (roomId) sessionStorage.removeItem(`sc2-${roomId}-history`);
          remoteResetHandlerRef.current?.();
          break;
        }

        case "resign": {
          setRoomPhase("finished");
          break;
        }

        case "ping": {
          send({ type: "pong", sessionId });
          break;
        }

        case "pong": {
          if (pongTimeoutRef.current) {
            clearTimeout(pongTimeoutRef.current);
            pongTimeoutRef.current = null;
          }
          break;
        }
      }
    });

    channel.subscribe((status) => {
      if (status === "SUBSCRIBED") {
        send({ type: "join", color: myColorRef.current, sessionId });

        pingTimerRef.current = setInterval(() => {
          send({ type: "ping", sessionId });
          pongTimeoutRef.current = setTimeout(() => {
            setOpponentConnected(false);
          }, 5000);
        }, 20000);
      }
    });

    return () => {
      if (pingTimerRef.current) clearInterval(pingTimerRef.current);
      if (pongTimeoutRef.current) clearTimeout(pongTimeoutRef.current);
      channel.unsubscribe();
      channelRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [roomId]);

  if (!roomId) return NOOP_SURFACE;

  return {
    roomId,
    myColor,
    roomPhase,
    opponentConnected,
    onRemoteMove,
    onRemoteSync,
    onRemoteReset,
    broadcastMove,
    broadcastReset,
    broadcastSync,
  };
}
