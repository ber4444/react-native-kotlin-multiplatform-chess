// Renders a chess piece (king/queen/rook/bishop/knight/pawn, white or black) as
// react-native-svg paths sourced from the original Android vector drawables.
//
// Mirrors the Compose `Piece` composable (GameScreen.kt) which drew a single
// DrawableResource via painterResource. Here we look up the path set by
// `<kind>_<light|dark>` and render each path on a 45×45 viewBox.

import Svg, { Path } from 'react-native-svg';

import { PIECE_PATHS, PIECE_VIEWBOX, type PiecePath } from './piece-paths.generated';

export type PieceKind = 'KING' | 'QUEEN' | 'ROOK' | 'BISHOP' | 'KNIGHT' | 'PAWN';
export type PieceColor = 'WHITE' | 'BLACK';

interface ChessPieceSvgProps {
  kind: string;
  color: string;
  size?: number;
}

function keyFor(kind: string, color: string): string {
  const shade = color === 'BLACK' ? 'dark' : 'light';
  return `${kind.toLowerCase()}_${shade}`;
}

function PathIcon({ paths, size, viewBox }: { paths: PiecePath[]; size: number; viewBox: number }) {
  return (
    <Svg width={size} height={size} viewBox={`0 0 ${viewBox} ${viewBox}`}>
      {paths.map((p, i) => (
        <Path
          key={i}
          d={p.d}
          fill={p.fill}
          stroke={p.stroke}
          strokeWidth={p.strokeWidth}
          strokeLinejoin={p.strokeLinejoin}
          strokeLinecap={p.strokeLinecap}
          fillRule={p.fillRule}
        />
      ))}
    </Svg>
  );
}

export function ChessPieceSvg({ kind, color, size = 40 }: ChessPieceSvgProps) {
  return <PathIcon paths={PIECE_PATHS[keyFor(kind, color)] ?? []} size={size} viewBox={PIECE_VIEWBOX} />;
}

// The source drawable is a white 24-unit Material icon that Android tints at draw time, so
// the size and the tint aren't in its path data.
const NO_WINNER_PATHS = (PIECE_PATHS.no_winner ?? []).map((p) => ({ ...p, fill: '#BE0000' }));

/** The "no winner" icon shown in the game-over popup for draws/stalemate. */
export function NoWinnerIcon({ size = 50 }: { size?: number }) {
  return <PathIcon paths={NO_WINNER_PATHS} size={size} viewBox={24} />;
}
