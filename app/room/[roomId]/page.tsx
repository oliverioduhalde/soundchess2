export const dynamic = "force-dynamic";

import OnlineSoundChessApp from "@/components/online-soundchess-app";

export default async function RoomPage({
  params,
}: {
  params: Promise<{ roomId: string }>;
}) {
  const { roomId } = await params;
  return <OnlineSoundChessApp roomId={roomId} />;
}
