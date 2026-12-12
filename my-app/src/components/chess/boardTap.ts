// Decides what a tap on the 3D board does. The 2D board gets the same rules for
// free from its per-square types (ChessBoard.tsx): only White's own pieces select,
// and only a highlighted legal target moves. The 3D board receives a bare
// (row, col), so it needs this explicitly, or a tap on an empty square becomes a
// selection and the next tap on a piece turns into a failed move (issue #27).
//
// Kept free of runtime imports so tests/board-tap.test.mjs can run it under plain Node.

export interface Square {
  row: number;
  col: number;
}

export interface BoardTapState {
  animating: boolean;
  turn: string;
  hasSelection: boolean;
  selectedRow: number;
  selectedCol: number;
  piecesWhite: readonly Square[];
}

export type BoardTapAction =
  | { kind: 'ignore' }
  | { kind: 'select'; row: number; col: number }
  | { kind: 'move'; row: number; col: number }
  | { kind: 'clearSelection' };

/**
 * @param legalTargets the selected piece's legal destinations (`parseLegalMoves(snapshot)`).
 */
export function resolveBoardTap(
  state: BoardTapState,
  legalTargets: readonly Square[],
  row: number,
  col: number,
): BoardTapAction {
  if (state.animating || state.turn !== 'WHITE') return { kind: 'ignore' };

  const isSelected = state.hasSelection && state.selectedRow === row && state.selectedCol === col;
  if (isSelected) return { kind: 'ignore' };

  // Castling targets are empty squares, and captures hold Black pieces, so a White
  // piece is never a legal target: a tap on one always (re)selects.
  if (state.piecesWhite.some((p) => p.row === row && p.col === col)) {
    return { kind: 'select', row, col };
  }

  if (!state.hasSelection) return { kind: 'ignore' };

  if (legalTargets.some((m) => m.row === row && m.col === col)) {
    return { kind: 'move', row, col };
  }

  // A tap elsewhere with a piece selected drops the selection, as before, but
  // without sending the core a move it would reject.
  return { kind: 'clearSelection' };
}
