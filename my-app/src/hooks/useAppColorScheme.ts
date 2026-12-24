// The system color scheme, safe to use in the statically exported web page.
//
// The export is rendered without a browser, so always in light. React doesn't patch styles
// that differ during hydration, so reading the real scheme on the first render would leave
// dark-mode users with a mix of both themes. Hydrate in light, then switch.

import { useSyncExternalStore } from 'react';
import { useColorScheme } from 'react-native';

const neverChanges = () => () => {};

export function useAppColorScheme(): 'light' | 'dark' {
  const scheme = useColorScheme();
  const hydrated = useSyncExternalStore(neverChanges, () => true, () => false);
  return hydrated && scheme === 'dark' ? 'dark' : 'light';
}
