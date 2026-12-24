// The web app's persisted choice of 3D renderer.
//
// The static export is rendered without localStorage, so hydration has to start from the
// default and pick up the stored value afterwards. useSyncExternalStore does exactly that;
// reading storage in a useState initializer left the picker showing the wrong renderer.

import { useSyncExternalStore } from 'react';

import type { BoardRendererBackend } from '@/components/chess/board-renderer/BoardRenderer';

const STORAGE_KEY = 'chess.renderer.web';
const DEFAULT_BACKEND: BoardRendererBackend = 'threejs';

const listeners = new Set<() => void>();
let current: BoardRendererBackend | null = null;

function read(): BoardRendererBackend {
  if (current === null) {
    current = DEFAULT_BACKEND;
    try {
      if (window.localStorage.getItem(STORAGE_KEY) === 'filament') current = 'filament';
    } catch { /* storage can be disabled, and doesn't exist on native */ }
  }
  return current;
}

function write(backend: BoardRendererBackend) {
  current = backend;
  try {
    window.localStorage.setItem(STORAGE_KEY, backend);
  } catch { /* the choice still applies until the page is closed */ }
  listeners.forEach((notify) => notify());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

export function useRendererPreference() {
  const backend = useSyncExternalStore(subscribe, read, () => DEFAULT_BACKEND);
  return [backend, write] as const;
}
