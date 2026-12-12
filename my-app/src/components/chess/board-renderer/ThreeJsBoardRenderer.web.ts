// Web/Electron adapter for the local @ber4444/chess-three-renderer package.

import type { BoardRenderer, SelectedSquare } from './BoardRenderer';
import type { CameraView, SceneDto } from '@/chess-core';
import type { Chess3DRenderer } from '@ber4444/chess-three-renderer';

/**
 * Encodes the piece records in the same compact form as Kotlin's
 * `Board3DScene.encode()`. The host owns this small wire adapter so the renderer
 * package remains independent from the chess session and core artifacts.
 */
function encodeScene(scene: SceneDto): string {
  let out = '';
  for (let i = 0; i < scene.pieces.length; i++) {
    const p = scene.pieces[i];
    if (i > 0) out += ';';
    out += `${p.kind},${p.color},${p.x},${p.y},${p.z},${p.rotationYDegrees}`;
  }
  return out;
}

export class ThreeJsBoardRenderer implements BoardRenderer {
  private canvas: HTMLCanvasElement | null = null;
  private handle: Chess3DRenderer | null = null;
  private animationFrame: number | null = null;

  async init(view: unknown): Promise<boolean> {
    const container = view as HTMLElement | null;
    if (!container) return false;

    const canvas = document.createElement('canvas');
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    canvas.style.display = 'block';
    canvas.style.touchAction = 'none';
    container.appendChild(canvas);

    let handle: Chess3DRenderer | null = null;
    try {
      const context = canvas.getContext('webgl2', { antialias: false, alpha: false });
      if (!context) {
        canvas.remove();
        return false;
      }
      // Import on demand so server rendering never initializes the WebGL backend.
      const { createChess3DRenderer } = await import('@ber4444/chess-three-renderer');
      handle = createChess3DRenderer({
        quality: 'balanced',
        // Frames the host did not ask for: the skybox arrived, the context came back,
        // or the quality profile stepped down.
        onInvalidate: () => this.scheduleRender(),
      });
      // The host owns the canvas backing size; the renderer only sizes its own targets.
      const size = this.backingSize(container.clientWidth, container.clientHeight);
      canvas.width = size.width;
      canvas.height = size.height;
      if (!(await handle.init(canvas, context, size.width, size.height))) {
        handle.dispose();
        canvas.remove();
        return false;
      }
      this.canvas = canvas;
      this.handle = handle;
      return true;
    } catch (error) {
      handle?.dispose();
      canvas.remove();
      console.warn('[chess3d] Could not initialize the local Three.js renderer', error);
      return false;
    }
  }

  setScene(scene: SceneDto): void {
    this.handle?.setScene(encodeScene(scene));
    this.scheduleRender();
  }

  setCamera(c: CameraView): void {
    this.handle?.setCamera(
      c.px, c.py, c.pz, c.tx, c.ty, c.tz, c.ux, c.uy, c.uz, c.fov, c.aspect,
    );
    this.scheduleRender();
  }

  // three.js selection highlight isn't driven through BoardRenderer (the bounce
  // is baked into the encoded scene when the Kotlin side lifts the piece).
  setSelected(_square: SelectedSquare | null): void {
    /* no-op for the three.js backend */
  }

  resize(w: number, h: number): void {
    const size = this.backingSize(w, h);
    const canvas = this.canvas;
    const changed = !!canvas && (canvas.width !== size.width || canvas.height !== size.height);
    if (canvas && changed) {
      canvas.width = size.width;
      canvas.height = size.height;
    }
    this.handle?.resize(size.width, size.height);
    // Assigning the backing size clears the canvas. Draw now rather than on the next
    // animation frame, or a live window resize flashes an empty frame.
    if (changed) this.renderNow();
    else this.scheduleRender();
  }

  dispose(): void {
    if (this.animationFrame !== null) cancelAnimationFrame(this.animationFrame);
    this.animationFrame = null;
    this.handle?.dispose();
    this.canvas?.remove();
    this.canvas = null;
    this.handle = null;
  }

  private backingSize(width: number, height: number) {
    const scale = Math.min(window.devicePixelRatio || 1, 2);
    return {
      width: Math.max(1, Math.round(width * scale)),
      height: Math.max(1, Math.round(height * scale)),
    };
  }

  private renderNow() {
    if (this.animationFrame !== null) cancelAnimationFrame(this.animationFrame);
    this.animationFrame = null;
    this.handle?.render();
  }

  private scheduleRender() {
    if (!this.handle || this.animationFrame !== null) return;
    this.animationFrame = requestAnimationFrame(() => {
      this.animationFrame = null;
      this.handle?.render();
    });
  }
}
