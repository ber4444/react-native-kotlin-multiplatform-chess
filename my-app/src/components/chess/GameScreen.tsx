// Port of ChessApp + GameScreen (GameScreen.kt / ChessApp.kt). Single screen:
// 2D board (default) or 3D board (toggle), with dialogs and controls overlaid.
// Board sizing matches the web/iOS rule: min(width, 0.85 × height) so it fits
// landscape windows (plan §7.1/§7.2).

import { useEffect, useMemo, useState } from 'react';
import {
  Platform,
  Pressable,
  StyleSheet,
  Switch,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import { parseLegalMoves } from '@/chess-core';
import { STRINGS } from '@/constants/chessStrings';
import { useChessTheme } from '@/constants/chessTheme';
import { getChessSession, useChessSnapshot } from '@/hooks/useChessSession';

import { ChessBoard } from './ChessBoard';
import { DrawOfferDialog } from './DrawOfferDialog';
import { GameControls } from './GameControls';
import { GameOverPopup } from './GameOverPopup';
import { PromotionDialog } from './PromotionDialog';

// The 3D board is mounted only when enabled; web/Electron can choose its GPU backend.
import { Board3D } from './Board3D';
import { resolveBoardTap } from './boardTap';
import type { BoardRendererBackend } from './board-renderer/BoardRenderer';

type WidthClass = 'Compact' | 'Medium' | 'Expanded';

const RENDERER_SETTING_KEY = 'chess.renderer.web';

function readRendererPreference(): BoardRendererBackend {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return 'filament';
  try {
    return window.localStorage.getItem(RENDERER_SETTING_KEY) === 'filament' ? 'filament' : 'threejs';
  } catch {
    return 'threejs';
  }
}

function widthClass(width: number): WidthClass {
  // ChessApp.kt breakpoints: <600 Compact, <840 Medium, else Expanded.
  if (width < 600) return 'Compact';
  if (width < 840) return 'Medium';
  return 'Expanded';
}

function boardPadding(wc: WidthClass): number {
  switch (wc) { case 'Compact': return 0; case 'Medium': return 12; case 'Expanded': return 18; }
}

export function GameScreen() {
  const session = getChessSession();
  const snapshot = useChessSnapshot(session);
  const theme = useChessTheme();
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const [hideWindow, setHideWindow] = useState(false);
  const [rendererBackend, setRendererBackend] = useState<BoardRendererBackend>(readRendererPreference);

  const wc = widthClass(width);
  const pad = boardPadding(wc);
  const boardSize = useMemo(
    () => Math.min(width - pad * 2, height * 0.85) - pad * 2,
    [width, height, pad],
  );

  // P0.5 spike: default to the 3D board so we can verify chess.glb renders via
  // Filament (Metal) on launch. The Kotlin core's ViewState default is show3D=true;
  // we honour it here rather than forcing 2D. Revisit the 2D-first default post-spike.
  // useEffect(() => { session.setShow3D(false); }, []);

  const show3D = snapshot.show3D;

  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return;
    try { window.localStorage.setItem(RENDERER_SETTING_KEY, rendererBackend); } catch { /* storage can be disabled */ }
  }, [rendererBackend]);

  const rendererPicker = Platform.OS === 'web' ? (
    <View style={[styles.rendererPicker, { top: insets.top + 46 }]}>
      <Text style={styles.rendererPickerLabel}>3D renderer</Text>
      <View style={styles.rendererOptions} accessibilityRole="radiogroup" accessibilityLabel="3D renderer">
        {(['filament', 'threejs'] as const).map((backend) => (
          <Pressable
            key={backend}
            accessibilityRole="radio"
            // react-native-web 0.21 ignores accessibilityState; aria-checked is what reaches the DOM.
            aria-checked={rendererBackend === backend}
            accessibilityLabel={backend === 'filament' ? 'Filament renderer' : 'Three.js renderer'}
            onPress={() => setRendererBackend(backend)}
            style={[styles.rendererOption, rendererBackend === backend && styles.rendererOptionSelected]}
          >
            <Text style={[styles.rendererOptionText, rendererBackend === backend && styles.rendererOptionTextSelected]}>
              {backend === 'filament' ? 'Filament' : 'Three.js'}
            </Text>
          </Pressable>
        ))}
      </View>
      <Text style={styles.rendererHint}>
        Desktop Chrome checks: Three.js showed the board sooner in RN Web (~155 ms vs ~254 ms); Filament used less whole-page JS heap (~35 MB vs ~72 MB). Both ran near 60 fps; GPU/Wasm memory and mobile performance were not measured.
      </Text>
    </View>
  ) : null;

  const onSelectSquare = (row: number, col: number) => session.selectSquare(row, col);
  const onMoveTo = (row: number, col: number) => {
    session.playerMove(snapshot.selectedRow, snapshot.selectedCol, row, col);
    session.clearSelection();
  };
  const onAnimationEnd = () => session.animationEnd();

  return (
    <View style={[styles.root, { backgroundColor: theme.isDark ? '#1a1a1a' : '#fff' }]}>
      {show3D && (
        // Full-screen FilamentView, rendered BEHIND the SafeAreaView so the skybox
        // fills the entire screen including under the top system bar.
        <View style={StyleSheet.absoluteFill}>
          <Board3D
            session={session}
            snapshot={snapshot}
            rendererBackend={rendererBackend}
            onSquareTapped={(row, col) => {
              const action = resolveBoardTap(snapshot, parseLegalMoves(snapshot), row, col);
              switch (action.kind) {
                case 'select':
                  onSelectSquare(action.row, action.col);
                  break;
                case 'move':
                  onMoveTo(action.row, action.col);
                  break;
                case 'clearSelection':
                  session.clearSelection();
                  break;
                case 'ignore':
                  break;
              }
            }}
          />
        </View>
      )}
      <SafeAreaView
        style={[styles.safe, show3D && { backgroundColor: 'transparent' }]}
        edges={['top', 'bottom']}
        pointerEvents={show3D ? 'box-none' : 'auto'}
      >
        {show3D ? (
          <>
            {/* 2D/3D toggle — anchored below the status bar (not overlapping it) */}
            <View style={[styles.toggleWrap, { top: insets.top + 8 }]}>
              <Text style={styles.toggleLabelLight}>
                {STRINGS.board_3d_toggle_label}
              </Text>
              <Switch
                value={snapshot.show3D}
                onValueChange={(v) => session.setShow3D(v)}
                disabled={snapshot.animating}
                accessibilityLabel="board_3d_toggle"
              />
            </View>
            {rendererPicker}
            {/* Controls — anchored above the bottom safe area */}
            <View style={[styles.controls3D, { bottom: insets.bottom + 16 }]}>
              <GameControls
                snapshot={snapshot}
                onReset={() => session.resetGame()}
                onOfferDraw={() => session.offerDraw()}
                transparentButtons
              />
            </View>
          </>
        ) : (
          <View style={styles.boardColumn}>
            <ChessBoard
              snapshot={snapshot}
              theme={theme}
              boardSize={boardSize}
              onSelectSquare={onSelectSquare}
              onMoveTo={onMoveTo}
              onAnimationEnd={onAnimationEnd}
            />
            <GameControls
              snapshot={snapshot}
              onReset={() => session.resetGame()}
              onOfferDraw={() => session.offerDraw()}
            />
            {/* 2D/3D toggle (top-end) */}
            <View style={styles.toggleWrap2D}>
              <Text style={[styles.toggleLabel, { color: theme.isDark ? '#ccc' : '#333' }]}>
                {STRINGS.board_3d_toggle_label}
              </Text>
              <Switch
                value={snapshot.show3D}
                onValueChange={(v) => session.setShow3D(v)}
                disabled={snapshot.animating}
                accessibilityLabel="board_3d_toggle"
              />
            </View>
          </View>
        )}
      </SafeAreaView>
      {snapshot.winState !== 'NONE' && !hideWindow && (
        <GameOverPopup
          winState={snapshot.winState}
          onPlayAgain={() => session.resetGame()}
          onCancel={() => {
            session.hideWindow();
            setHideWindow(true);
          }}
        />
      )}
      {snapshot.pendingPromotion && (
        <PromotionDialog
          color="WHITE"
          onSelect={(ord) => session.promote(ord)}
          onDismiss={() => session.cancelPromotion()}
        />
      )}
      {snapshot.drawOfferBy === 'BLACK' && snapshot.winState === 'NONE' && (
        <DrawOfferDialog
          onAccept={() => session.acceptDrawOffer()}
          onDecline={() => session.declineDrawOffer()}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  safe: { flex: 1 },
  boardColumn: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12 },
  controls3D: {
    position: 'absolute',
    bottom: 16,
    left: 0,
    right: 0,
    alignItems: 'center',
  },
  toggleWrap: {
    position: 'absolute',
    top: 8,
    right: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    zIndex: 5,
  },
  rendererPicker: {
    position: 'absolute',
    right: 12,
    alignItems: 'flex-end',
    gap: 4,
    padding: 6,
    maxWidth: '82%',
    borderRadius: 12,
    backgroundColor: 'rgba(0,0,0,0.65)',
    zIndex: 6,
  },
  rendererPickerLabel: { color: '#fff', fontSize: 11, marginHorizontal: 4 },
  rendererOptions: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  rendererHint: { color: '#fff', fontSize: 9, lineHeight: 12, textAlign: 'right', maxWidth: 260 },
  rendererOption: { paddingHorizontal: 8, paddingVertical: 5, borderRadius: 14 },
  rendererOptionSelected: { backgroundColor: '#fff' },
  rendererOptionText: { color: '#fff', fontSize: 12, fontWeight: '600' },
  // The selected pill is white, so its label needs a dark colour to stay readable.
  rendererOptionTextSelected: { color: '#111' },
  toggleWrap2D: {
    position: 'absolute',
    top: 8,
    right: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    zIndex: 5,
  },
  toggleLabel: { fontSize: 14 },
  toggleLabelLight: { fontSize: 14, color: '#fff', fontWeight: '600' },
});

export default GameScreen;
