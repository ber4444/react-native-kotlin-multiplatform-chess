// Stops react-native-filament's render loop while the 3D board is unchanged.
//
// FilamentView redraws on every display refresh for as long as it is visible, which kept a
// CPU core and the GPU busy under a board nobody was touching. The view keeps showing its last
// frame when the loop stops, so the loop only has to run while something changes.
//
// FilamentView also starts the loop itself when its surface is (re)created. The countdown
// therefore lives in a render callback: however the loop was started, it stops again.

/* Shared values are written from the worklet thread by design; the rule takes them for state. */
/* eslint-disable react-hooks/immutability */

import { useCallback, useEffect, useRef } from 'react';
import { AppState } from 'react-native';
import { RenderCallbackContext, useFilamentContext } from 'react-native-filament';
import { useSharedValue } from 'react-native-worklets-core';

/** Frames drawn after a change. Filament may skip some while the GPU is busy, so draw spares. */
const SETTLE_FRAMES = 30;
/** After a resize or a return to the app, when the native surface can change later than React. */
export const SURFACE_SETTLE_FRAMES = 120;
/**
 * On Android the stopped loop leaves one frame callback queued. Starting again before it has
 * run would leave two loops going, so a restart waits until it is certainly gone.
 */
const RESTART_DELAY_MS = 50;

/** Draws the scene for at least `frames` more frames. */
export type RequestRender = (frames?: number) => void;

/** Must be called once, below <FilamentScene>. Request a render after every scene change. */
export function useRenderOnDemand(): RequestRender {
  const { choreographer, workletContext } = useFilamentContext();
  const framesLeft = useSharedValue(SURFACE_SETTLE_FRAMES);
  const stoppedAt = useSharedValue(0);
  const mounted = useRef(false);

  RenderCallbackContext.useRenderCallback(() => {
    'worklet';
    framesLeft.value -= 1;
    if (framesLeft.value > 0) return;
    framesLeft.value = SETTLE_FRAMES; // for the next start, whoever makes it
    stoppedAt.value = Date.now();
    choreographer.stop(); // this frame is still drawn
  }, [choreographer, framesLeft, stoppedAt]);

  const requestRender = useCallback<RequestRender>(
    (frames = SETTLE_FRAMES) => {
      const attempt = () => {
        // iOS must not draw in the background. Coming back requests a render (below).
        if (!mounted.current || AppState.currentState === 'background') return;
        // On the worklet thread, so that this can't interleave with the countdown, and runs
        // after scene changes that were queued before it.
        workletContext
          .runAsync(() => {
            'worklet';
            if (framesLeft.value < frames) framesLeft.value = frames;
            if (Date.now() - stoppedAt.value < RESTART_DELAY_MS) return false;
            choreographer.start();
            return true;
          })
          .then(
            (started) => {
              if (!started) setTimeout(attempt, RESTART_DELAY_MS);
            },
            (error: unknown) => {
              // Leaving 3D releases the choreographer before requests still queued.
              if (mounted.current) console.error('Could not redraw the 3D board', error);
            },
          );
      };
      attempt();
    },
    [choreographer, framesLeft, stoppedAt, workletContext],
  );

  useEffect(() => {
    mounted.current = true;
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') requestRender(SURFACE_SETTLE_FRAMES);
    });
    return () => {
      mounted.current = false;
      subscription.remove();
    };
  }, [requestRender]);

  return requestRender;
}
