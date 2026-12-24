// Web 3D board host. Owns the DOM surface + gestures; delegates rendering to the
// BoardRenderer interface, which createBoardRenderer implements with Filament or Three.js.
// On each snapshot we push setScene(currentScene()) + setCamera(currentCamera());
// tap/drag/zoom forward into the Kotlin OrbitCameraController + BoardRayPicker so
// 2D and 3D selection stay in sync.

import { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { CameraView } from '@/chess-core';
import type { ChessSession, ChessSnapshot } from '@/chess-core';

import { STRINGS } from '@/constants/chessStrings';

import { ChessLoader } from './ChessLoader';
import { createBoardRenderer } from './board-renderer/createBoardRenderer.web';
import type { BoardRenderer, BoardRendererBackend } from './board-renderer/BoardRenderer';
import { moveAnimationKey } from './moveAnimationKey';
import { watchDevicePixelRatio } from './watchDevicePixelRatio';

interface Board3DProps {
  session: ChessSession;
  snapshot: ChessSnapshot;
  onSquareTapped: (row: number, col: number) => void;
  rendererBackend?: BoardRendererBackend;
}

const CONTAINER_ID = 'chess-3d-canvas-host';

// three.js PerspectiveCamera.fov is VERTICAL. The Kotlin core reports the landscape
// vertical fov (50°); in portrait (aspect < 1) BoardRayPicker widens it to hold a fixed
// ~60° HORIZONTAL fov, so the renderer must project with that same widened vertical fov or
// taps land off in portrait. Landscape is unchanged. Mirrors the native Filament path.
function projectionCamera(session: ChessSession): CameraView {
  const c = session.currentCamera();
  if (c.aspect >= 1) return c;
  const fov = (2 * Math.atan(Math.tan((60 * Math.PI / 180) / 2) / c.aspect)) * (180 / Math.PI);
  return new CameraView(
    c.px, c.py, c.pz, c.tx, c.ty, c.tz, c.ux, c.uy, c.uz, fov, c.aspect,
  );
}

function pushSceneAndCamera(renderer: BoardRenderer, session: ChessSession) {
  renderer.setScene(session.currentScene());
  renderer.setCamera(projectionCamera(session));
}

export function Board3D({ session, snapshot, onSquareTapped, rendererBackend = 'threejs' }: Board3DProps) {
  const [ready, setReady] = useState(false);
  const readyRef = useRef(false);
  const rendererRef = useRef<BoardRenderer | null>(null);

  // The DOM gesture listeners live for the renderer's full lifetime, while the
  // parent replaces this callback whenever the chess snapshot changes. Keep the
  // subscription stable and dispatch taps to the latest move-state callback.
  const onSquareTappedRef = useRef(onSquareTapped);
  useEffect(() => {
    onSquareTappedRef.current = onSquareTapped;
  }, [onSquareTapped]);

  useEffect(() => {
    let disposed = false;
    let detachGestures: (() => void) | null = null;
    let resizeObserver: ResizeObserver | null = null;
    let stopWatchingPixelRatio: (() => void) | null = null;
    const renderer = createBoardRenderer(rendererBackend);
    rendererRef.current = renderer;

    const host = document.getElementById(CONTAINER_ID);
    if (!host) return;

    // The renderers never size their canvas on their own, so the host follows its
    // box for the renderer's whole life, not just at init: without this, resizing
    // the window stretches the first frame's backing store over the new box, and
    // taps are picked with the old aspect.
    const fitToHost = () => {
      const rect = host.getBoundingClientRect();
      if (rect.width < 1 || rect.height < 1) return;
      // Camera first, so a renderer that draws inside resize() uses the new aspect.
      session.cameraResize(rect.width / rect.height);
      pushSceneAndCamera(renderer, session);
      renderer.resize(Math.round(rect.width), Math.round(rect.height));
    };

    renderer.init(host).then((ok) => {
      if (disposed) return;
      if (!ok) {
        // No WebGL, or the Filament runtime didn't load: play on in 2D.
        session.markBoard3DUnavailable();
        return;
      }
      fitToHost();
      resizeObserver = new ResizeObserver(fitToHost);
      resizeObserver.observe(host);
      // Moving to a display with another pixel ratio leaves the CSS box as it is, so
      // the observer stays quiet; refit so the backing store matches the new ratio.
      stopWatchingPixelRatio = watchDevicePixelRatio(window, fitToHost);
      detachGestures = attachGestureHandlers(
        host,
        session,
        (row, col) => onSquareTappedRef.current(row, col),
        renderer,
      );
      readyRef.current = true;
      setReady(true);
    });

    return () => {
      disposed = true;
      resizeObserver?.disconnect();
      stopWatchingPixelRatio?.();
      detachGestures?.();
      renderer.dispose();
      rendererRef.current = null;
      readyRef.current = false;
      setReady(false);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rendererBackend]);

  // Push scene + camera on every snapshot change.
  useEffect(() => {
    const renderer = rendererRef.current;
    if (!renderer || !readyRef.current) return;
    pushSceneAndCamera(renderer, session);
  }, [snapshot, session]);

  // In 3D mode the animation "completes" once the encoded scene reaches its
  // resting state — mirror the wasm path's short delay before animationEnd().
  const animationKey = moveAnimationKey(snapshot);
  useEffect(() => {
    if (!animationKey || !ready) return;
    const id = setTimeout(() => session.animationEnd(), 60);
    return () => clearTimeout(id);
  }, [animationKey, ready, session]);

  return (
    <View style={StyleSheet.absoluteFill}>
      <View id={CONTAINER_ID} style={StyleSheet.absoluteFill} />
      {!ready && (
        <View style={StyleSheet.absoluteFill} pointerEvents="none">
          <ChessLoader text={STRINGS.loading_3d_engine} />
        </View>
      )}
    </View>
  );
}

/**
 * Wires DOM pointer/wheel events on the renderer surface to the Kotlin
 * OrbitCameraController (drag/zoom) and BoardRayPicker (tap). Returns a cleanup
 * fn that detaches everything. Drag/zoom re-push scene+camera each event.
 */
function attachGestureHandlers(
  host: HTMLElement,
  session: ChessSession,
  onSquareTapped: (row: number, col: number) => void,
  renderer: BoardRenderer,
): () => void {
  let lastX = 0, lastY = 0, downX = 0, downY = 0, downT = 0, dragging = false;

  const onPointerDown = (e: PointerEvent) => {
    dragging = true;
    lastX = e.clientX; lastY = e.clientY;
    downX = e.clientX; downY = e.clientY; downT = Date.now();
    (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
  };
  const onPointerMove = (e: PointerEvent) => {
    if (!dragging) return;
    const rect = host.getBoundingClientRect();
    const dx = (e.clientX - lastX) / rect.width;
    const dy = (e.clientY - lastY) / rect.height;
    if (dx !== 0 || dy !== 0) {
      session.cameraDrag(dx, dy);
      pushSceneAndCamera(renderer, session);
    }
    lastX = e.clientX; lastY = e.clientY;
  };
  const onPointerUp = (e: PointerEvent) => {
    dragging = false;
    const moved = Math.hypot(e.clientX - downX, e.clientY - downY);
    const elapsed = Date.now() - downT;
    if (moved < 8 && elapsed < 300) {
      const rect = host.getBoundingClientRect();
      const xNorm = (e.clientX - rect.left) / rect.width;
      const yNorm = (e.clientY - rect.top) / rect.height;
      const idx = session.pickSquareFromRay(xNorm, yNorm);
      if (idx >= 0 && idx < 64) {
        onSquareTapped(Math.floor(idx / 8), idx % 8);
        pushSceneAndCamera(renderer, session);
      }
    }
  };
  const onWheel = (e: WheelEvent) => {
    e.preventDefault();
    session.cameraZoom(e.deltaY > 0 ? 1.1 : 0.9);
    pushSceneAndCamera(renderer, session);
  };

  host.addEventListener('pointerdown', onPointerDown);
  host.addEventListener('pointermove', onPointerMove);
  host.addEventListener('pointerup', onPointerUp);
  host.addEventListener('pointercancel', onPointerUp);
  host.addEventListener('wheel', onWheel, { passive: false });

  return () => {
    host.removeEventListener('pointerdown', onPointerDown);
    host.removeEventListener('pointermove', onPointerMove);
    host.removeEventListener('pointerup', onPointerUp);
    host.removeEventListener('pointercancel', onPointerUp);
    host.removeEventListener('wheel', onWheel);
  };
}
