// Calls `onChange` whenever window.devicePixelRatio changes, e.g. when the window
// moves between a Retina and a non-Retina display. A ResizeObserver doesn't fire
// then, because the CSS box stays the same (issue #30).
//
// A `(resolution: Ndppx)` media query only reports leaving N, so after each change
// the listener re-registers for the new ratio. Returns a function that stops watching.
//
// Takes the window as a parameter and has no runtime imports, so
// tests/watch-device-pixel-ratio.test.mjs can drive it with a fake under plain Node.

export interface DevicePixelRatioWindow {
  readonly devicePixelRatio: number;
  matchMedia(query: string): Pick<MediaQueryList, 'addEventListener' | 'removeEventListener'>;
}

export function watchDevicePixelRatio(win: DevicePixelRatioWindow, onChange: () => void): () => void {
  let stopCurrent: (() => void) | null = null;

  const listen = () => {
    const query = win.matchMedia(`(resolution: ${win.devicePixelRatio}dppx)`);
    const handler = () => {
      stopCurrent?.();
      listen();
      onChange();
    };
    query.addEventListener('change', handler);
    stopCurrent = () => {
      query.removeEventListener('change', handler);
      stopCurrent = null;
    };
  };

  listen();
  return () => stopCurrent?.();
}
