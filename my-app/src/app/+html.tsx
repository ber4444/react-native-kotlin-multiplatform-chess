// The HTML shell of the static web export (web and Electron only).

import { ScrollViewStyleReset } from 'expo-router/html';
import type { PropsWithChildren } from 'react';

const DESCRIPTION =
  'Play 3D chess in the browser: a React Native app with all of its game logic in Kotlin.';

export default function Root({ children }: PropsWithChildren) {
  return (
    <html lang="en">
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1, shrink-to-fit=no" />
        <meta name="description" content={DESCRIPTION} />
        <ScrollViewStyleReset />
      </head>
      <body>{children}</body>
    </html>
  );
}
