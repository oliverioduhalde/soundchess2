# SoundChess

SoundChess is a Duchamp-inspired online chess experience built with Next.js for Vercel.

## Current scope

- Fullscreen chessboard
- Custom minimal piece set
- Local PvP on a single screen
- Ready to deploy on Vercel

## Next online step

The current build is the visual and gameplay foundation. For true browser-to-browser PvP on Vercel, the correct setup is:

- Next.js app deployed on Vercel
- Realtime transport through a dedicated provider such as Ably, Liveblocks, Pusher, or Supabase Realtime
- Optional persistence layer for rooms and match history

Vercel hosts the app cleanly, but the realtime session layer should be added as a separate service in the next iteration.
