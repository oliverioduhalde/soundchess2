"use client";

import { useRouter } from "next/navigation";
import SoundChessApp from "@/components/soundchess-app";
import { generateRoomId } from "@/lib/soundchess/room";

export default function Home() {
  const router = useRouter();
  return (
    <SoundChessApp
      onPlayOnline={() => router.push(`/room/${generateRoomId()}`)}
    />
  );
}
