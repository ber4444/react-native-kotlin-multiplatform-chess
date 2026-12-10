// Web/Electron factory. Both GPU backends are available behind the persisted renderer setting.
import type { BoardRendererBackend, BoardRendererFactory } from './BoardRenderer';
import { FilamentWebBoardRenderer } from './FilamentWebBoardRenderer.web';
import { ThreeJsBoardRenderer } from './ThreeJsBoardRenderer.web';

export const createBoardRenderer = (
  backend: BoardRendererBackend = 'threejs',
): ReturnType<BoardRendererFactory> =>
  backend === 'filament' ? new FilamentWebBoardRenderer() : new ThreeJsBoardRenderer();
