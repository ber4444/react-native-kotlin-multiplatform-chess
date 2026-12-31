// React bindings for the Kotlin/JS ChessSession. The session is a singleton
// (one game per app lifetime); useChessSnapshot subscribes and re-renders on
// every state change emitted from the Kotlin core.

import { useEffect, useState } from 'react';

import { ChessSession, createJsChessEngine, type ChessSnapshot } from '@/chess-core';
import Stockfish from '../../modules/stockfish';

declare global {
  interface Window {
    desktopBridge?: {
      isElectron: boolean;
      getBestMove: (fen: string, thinkTimeMs: number) => Promise<string | null>;
    };
  }
}

let sessionInstance: ChessSession | null = null;

/** Returns the process-wide ChessSession singleton (lazily created). */
export function getChessSession(): ChessSession {
  if (!sessionInstance) {
    sessionInstance = new ChessSession();
    attachPlatformEngine(sessionInstance);
  }
  return sessionInstance;
}

/**
 * Attaches the platform's Stockfish so Black plays engine-strength moves. Whenever it has no move
 * to give, the Kotlin core's pickMoveCPU fallback plays for Black.
 */
function attachPlatformEngine(session: ChessSession) {
  // Android and iOS: the local Expo module (modules/stockfish). Web and Electron: Stockfish.js in a
  // Web Worker, behind the same interface.
  const bundled = Stockfish;

  // Electron desktop — system stockfish via Node child_process (electron/main.cjs), or the bundled
  // one if none is installed.
  if (typeof window !== 'undefined' && window.desktopBridge?.getBestMove) {
    const bridge = window.desktopBridge;
    session.attachEngine(createJsChessEngine(async (fen, thinkTimeMs) =>
      (await bridge.getBestMove(fen, thinkTimeMs))
        ?? (await bundled?.getBestMove(fen, thinkTimeMs))
        ?? null));
    return;
  }
  if (!bundled) return;
  // There is nobody to play against while the web export prerenders.
  if (typeof window !== 'undefined') bundled.preload?.();
  session.attachEngine(createJsChessEngine((fen, thinkTimeMs) => bundled.getBestMove(fen, thinkTimeMs)));
}

/**
 * Subscribes to the chess-core snapshot stream. The initial value is read
 * synchronously via getSnapshot() so the first render has real state; updates
 * arrive through subscribe() (asynchronously, from the Kotlin coroutine scope).
 */
export function useChessSnapshot(session: ChessSession = getChessSession()): ChessSnapshot {
  const [snapshot, setSnapshot] = useState<ChessSnapshot>(() => session.getSnapshot());

  useEffect(() => {
    const unsubscribe = session.subscribe(setSnapshot);
    return unsubscribe;
  }, [session]);

  return snapshot;
}

/** Invalid-position sentinel mirroring the Kotlin INVALID_POSITION constant. */
export const INVALID_POSITION = -9;
