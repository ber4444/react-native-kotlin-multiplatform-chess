// Root layout. The chess app is a single screen, so this sets up a header-less
// Stack and the system color scheme.
//
// GestureHandlerRootView wraps the app so react-native-gesture-handler can drive
// the 3D camera (drag-to-orbit, pinch-to-zoom) inside <Board3D/>.

import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import Head from 'expo-router/head';
import { Platform } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import { STRINGS } from '@/constants/chessStrings';
import { useAppColorScheme } from '@/hooks/useAppColorScheme';

export default function RootLayout() {
  const colorScheme = useAppColorScheme();
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      {/* Puts the title in the static HTML; the screen option only sets it at runtime.
          Web only: on iOS, Head sets up Handoff, which needs a hosted origin. */}
      {Platform.OS === 'web' && (
        <Head>
          <title>{STRINGS.app_name}</title>
        </Head>
      )}
      <ThemeProvider value={colorScheme === 'dark' ? DarkTheme : DefaultTheme}>
        <Stack screenOptions={{ headerShown: false }}>
          <Stack.Screen name="index" options={{ title: STRINGS.app_name }} />
        </Stack>
      </ThemeProvider>
    </GestureHandlerRootView>
  );
}
