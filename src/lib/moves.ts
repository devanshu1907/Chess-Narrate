import { Chess, type Move, type Square } from 'chess.js';

export interface MoveItem {
  san: string;
  from: string;
  to: string;
  piece: string;
  fen: string; // the position after the move
  isOnlyMove: boolean; // no other move was legal
  isSacrifice: boolean;
  offered: number; // what the sacrifice gives up, in pawns. 0 if it isn't one.
  clock?: number; // seconds this player had left after the move, if the PGN says
}

// The king is never captured, so his value only makes him the last one to join an exchange
export const VALUE: Record<string, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 100 };

// Captures on this square with the cheapest piece that legally can, so a pinned piece doesn't count
function captureOn(chess: Chess, square: Square): Move | null {
  const attackers = chess
    .attackers(square, chess.turn())
    .sort((a, b) => VALUE[chess.get(a)!.type] - VALUE[chess.get(b)!.type]);
  for (const from of attackers) {
    try {
      return chess.move({ from, to: square, promotion: 'q' });
    } catch {
      // Not legal: try the next piece
    }
  }
  return null;
}

// What the side to move wins by capturing here, if both sides keep taking back and stop when it no longer pays
function exchange(chess: Chess, square: Square): number {
  const capture = captureOn(chess, square);
  if (!capture) return 0;
  const won = VALUE[capture.captured!] - exchange(chess, square);
  chess.undo();
  return Math.max(0, won);
}

// A sacrifice leaves a piece (not a pawn) to be taken for more than the move just won. For the piece that
// moved, any loss counts. One left behind has to cost two pawns or more, or every loose piece would qualify.
// chess is the position after the move. Returns the most it gives up, in pawns, or 0 if it isn't a sacrifice.
export function sacrificeSize(chess: Chess, move: Move): number {
  const taken = move.captured ? VALUE[move.captured] : 0;
  const losses = chess
    .board()
    .flat()
    .filter((piece) => piece !== null)
    .filter((piece) => piece.color === move.color && piece.type !== 'p' && piece.type !== 'k')
    .map((piece) => ({ piece, loss: exchange(chess, piece.square) - taken }))
    .filter(({ piece, loss }) => loss >= (piece.square === move.to ? 1 : 2));
  return Math.max(0, ...losses.map(({ loss }) => loss));
}

export interface Target {
  isCapture: boolean;
  isPromotion: boolean;
}

// Where the piece on this square can go. Null if it isn't a piece of the side to move.
export function targetsFrom(fen: string, square: string): Record<string, Target> | null {
  const chess = new Chess(fen);
  if (chess.get(square as Square)?.color !== chess.turn()) return null;
  return Object.fromEntries(
    chess
      .moves({ square: square as Square, verbose: true })
      .map((move) => [move.to, { isCapture: !!move.captured, isPromotion: !!move.promotion }])
  );
}

// Plays a move on the board and describes it. Throws if the move is illegal.
export function playMove(chess: Chess, input: string | { from: string; to: string; promotion?: string }): MoveItem {
  const isOnlyMove = chess.moves().length === 1;
  const move = chess.move(input);
  const offered = sacrificeSize(chess, move);
  return {
    san: move.san,
    from: move.from,
    to: move.to,
    piece: move.piece,
    fen: chess.fen(),
    isOnlyMove,
    isSacrifice: offered > 0,
    offered,
  };
}
