"use client";

import SoundChessApp from "@/components/soundchess-app";
import RoomHud from "@/components/room-hud";
import { useOnlineRoom } from "@/hooks/useOnlineRoom";

export default function OnlineSoundChessApp({ roomId }: { roomId: string }) {
  const online = useOnlineRoom(roomId);

  return (
    <>
      <SoundChessApp online={online} />
      <RoomHud
        roomId={roomId}
        myColor={online.myColor}
        roomPhase={online.roomPhase}
        opponentConnected={online.opponentConnected}
      />
    </>
  );
}
