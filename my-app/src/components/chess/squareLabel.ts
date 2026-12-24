// Screen-reader names for the 2D board's squares, e.g. "e2, white pawn".

/** Row 0 is Black's back rank (rank 8); column 0 is the a-file. */
export function squareName(row: number, col: number): string {
  return `${'abcdefgh'[col]}${8 - row}`;
}

export function squareLabel(
  row: number,
  col: number,
  piece?: { kind: string; color: string },
  isLegalTarget = false,
): string {
  const parts = [squareName(row, col)];
  if (piece) parts.push(`${piece.color} ${piece.kind}`.toLowerCase());
  if (isLegalTarget) parts.push(piece ? 'can capture' : 'can move here');
  return parts.join(', ');
}
