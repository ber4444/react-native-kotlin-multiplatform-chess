// Web/Electron adapter for the Compose Filament Wasm renderer. The generated
// glue and KTX assets come from the Compose repository during prepare:assets.
import type { CameraView, SceneDto } from '@/chess-core';
import { CHESS3D_FILAMENT_JS } from './filament-web-renderer.generated';
import type { BoardRenderer, SelectedSquare } from './BoardRenderer';

type FilamentWebApi = {
  isReady: boolean;
  init(canvas: HTMLCanvasElement): void;
  setScene(encoded: string): void;
  setCamera(
    px: number, py: number, pz: number,
    tx: number, ty: number, tz: number,
    ux: number, uy: number, uz: number,
    fov: number, aspect: number,
  ): void;
  resize(width: number, height: number): void;
  setRenderingActive(active: boolean): void;
  dispose(): void;
};

declare global {
  interface Window {
    Filament?: unknown;
    chess3dFilament?: FilamentWebApi;
  }
}

function encodeScene(scene: SceneDto): string {
  let out = '';
  for (let i = 0; i < scene.pieces.length; i++) {
    const p = scene.pieces[i];
    if (i > 0) out += ';';
    out += `${p.kind},${p.color},${p.x},${p.y},${p.z},${p.rotationYDegrees}`;
  }
  return out;
}

// Pinned release, with the hash of its filament.js, so a tampered CDN copy won't run.
const FILAMENT_SRC = 'https://unpkg.com/filament@1.53.4/filament.js';
const FILAMENT_INTEGRITY = 'sha384-flFOZJo0trO9MFcSV8bHb3Gc9+2k8RpknRBb8irH03d+9QZryRY9qrpHT3ksQj79';

function loadScript(src: string, integrity: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = src;
    script.integrity = integrity;
    script.crossOrigin = 'anonymous';
    script.onload = () => resolve();
    script.onerror = () => reject(new Error(`Could not load Filament runtime: ${src}`));
    document.head.appendChild(script);
  });
}

async function ensureFilament(): Promise<FilamentWebApi> {
  if (!window.Filament) await loadScript(FILAMENT_SRC, FILAMENT_INTEGRITY);
  if (!window.Filament) throw new Error('Filament runtime did not initialize');

  if (!window.chess3dFilament) {
    const script = document.createElement('script');
    script.textContent = CHESS3D_FILAMENT_JS;
    document.head.appendChild(script);
  }
  if (!window.chess3dFilament) throw new Error('Filament chess renderer glue did not initialize');
  return window.chess3dFilament;
}

// The glue is a page-wide singleton, so only the renderer that last started it may stop it.
let glueOwner: FilamentWebBoardRenderer | null = null;

export class FilamentWebBoardRenderer implements BoardRenderer {
  private canvas: HTMLCanvasElement | null = null;
  private api: FilamentWebApi | null = null;
  private width = 1;
  private height = 1;
  /** Set by dispose(), which can run while init() is still waiting. */
  private disposed = false;

  async init(view: unknown): Promise<boolean> {
    const container = view as HTMLElement | null;
    if (!container) return false;

    const canvas = document.createElement('canvas');
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    canvas.style.display = 'block';
    canvas.style.touchAction = 'none';
    this.canvas = canvas;
    container.appendChild(canvas);

    try {
      this.resize(container.clientWidth, container.clientHeight);
      const api = await ensureFilament();
      if (this.disposed) return false;
      glueOwner = this;
      api.init(canvas);
      await this.waitUntilReady(api);
      if (this.disposed) {
        if (glueOwner === this) api.dispose();
        return false;
      }
      this.api = api;
      api.resize(this.width, this.height);
      api.setRenderingActive(false);
      return true;
    } catch (error) {
      this.dispose();
      console.warn('[filament] Could not initialize the web renderer', error);
      return false;
    }
  }

  setScene(scene: SceneDto): void {
    this.api?.setScene(encodeScene(scene));
  }

  setCamera(camera: CameraView): void {
    this.api?.setCamera(
      camera.px, camera.py, camera.pz,
      camera.tx, camera.ty, camera.tz,
      camera.ux, camera.uy, camera.uz,
      camera.fov, camera.aspect,
    );
  }

  setSelected(_square: SelectedSquare | null): void {
    // Selection animation is already represented in Kotlin's scene data.
  }

  resize(widthPx: number, heightPx: number): void {
    const scale = Math.min(window.devicePixelRatio || 1, 2);
    this.width = Math.max(1, Math.round(widthPx * scale));
    this.height = Math.max(1, Math.round(heightPx * scale));
    if (this.canvas) {
      this.canvas.width = this.width;
      this.canvas.height = this.height;
    }
    this.api?.resize(this.width, this.height);
  }

  dispose(): void {
    this.disposed = true;
    if (glueOwner === this) this.api?.dispose();
    this.api = null;
    this.canvas?.remove();
    this.canvas = null;
  }

  private waitUntilReady(api: FilamentWebApi): Promise<void> {
    return new Promise((resolve, reject) => {
      const startedAt = Date.now();
      const timer = window.setInterval(() => {
        if (api.isReady) {
          window.clearInterval(timer);
          resolve();
        } else if (Date.now() - startedAt > 30_000) {
          window.clearInterval(timer);
          reject(new Error('Filament web renderer initialization timed out'));
        }
      }, 50);
    });
  }
}
