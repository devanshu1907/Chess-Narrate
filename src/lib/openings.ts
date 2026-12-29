// Opening names from Lichess's public-domain list, in public/openings.json, and the moves between them,
// in public/opening-moves.json (see scripts/build-openings.mjs).
import { Chess } from 'chess.js';

export type OpeningNames = Record<string, string>; // openingKey(FEN) -> name

export interface Opening {
  name: string;
  moves: number; // how many half-moves the game stayed in known openings
}

// The pieces, the side to move and castling. Leaving out the move counters lets a game match an
// opening it reached by a different move order.
export const openingKey = (fen: string) => fen.split(' ').slice(0, 3).join(' ');

const nameOf = (fen: string, names: OpeningNames): string | null => {
  const key = openingKey(fen);
  return Object.hasOwn(names, key) ? names[key] : null;
};

// The last named position in the game wins, because it is the most exact name
export function findOpening(moves: { fen: string }[], names: OpeningNames): Opening | null {
  for (let i = moves.length - 1; i >= 0; i--) {
    const name = nameOf(moves[i].fen, names);
    if (name) return { name, moves: i + 1 };
  }
  return null;
}

export interface OpeningBook {
  names: OpeningNames;
  next: Record<string, string>; // openingKey(FEN) -> the moves that stay in a named line and how many lines each has, like "e5 1033 c5 410"
}

export interface PredictedMove {
  san: string;
  share: number; // percent of the named lines from here
  leadsTo: string | null; // the opening it makes, or the one it usually ends in
}

const nextFrom = (fen: string, { next }: OpeningBook) => {
  const key = openingKey(fen);
  const words = Object.hasOwn(next, key) ? next[key].split(' ') : [];
  // The key leaves out en passant, so a listed capture can be illegal in this game
  const legal = new Set(words.length > 0 ? new Chess(fen).moves() : []);
  return words.flatMap((san, i) => (i % 2 === 0 && legal.has(san) ? [{ san, lines: Number(words[i + 1]) }] : []));
};

// Follows the busiest line from a position, and names the last opening on the way
export function mainLine(fen: string, book: OpeningBook, length = 6): { moves: string[]; name: string | null } {
  const chess = new Chess(fen);
  const moves: string[] = [];
  let name: string | null = null;
  while (moves.length < length) {
    const [best] = nextFrom(chess.fen(), book);
    if (!best) break;
    chess.move(best.san);
    moves.push(best.san);
    name = nameOf(chess.fen(), book.names) ?? name;
  }
  return { moves, name };
}

// The moves most likely to come next, judged by how many named lines go through each. Empty once the game leaves the openings.
export function predictMoves(fen: string, book: OpeningBook, limit = 3): PredictedMove[] {
  const moves = nextFrom(fen, book);
  const total = moves.reduce((sum, { lines }) => sum + lines, 0);
  return moves.slice(0, limit).map(({ san, lines }) => {
    const chess = new Chess(fen);
    chess.move(san);
    const after = chess.fen();
    return { san, share: (100 * lines) / total, leadsTo: nameOf(after, book.names) ?? mainLine(after, book).name };
  });
}

// "2...Nc6 3.Bb5 a6"
export function writeLine(fen: string, moves: string[]): string {
  const [, turn, , , , number] = fen.split(' ');
  let ply = (Number(number) - 1) * 2 + (turn === 'b' ? 1 : 0);
  return moves
    .map((san, i) => {
      const move = Math.floor(ply / 2) + 1;
      const isWhite = ply++ % 2 === 0;
      return isWhite ? `${move}.${san}` : i === 0 ? `${move}...${san}` : san;
    })
    .join(' ');
}

const download = async (file: string) => {
  const response = await fetch(file);
  if (!response.ok) throw new Error(`${file}: ${response.status}`);
  return response.json();
};

let loading: Promise<OpeningBook> | null = null;

// Downloads both lists once, the first time a game needs them
export function loadOpenings(): Promise<OpeningBook> {
  loading ??= Promise.all([
    download('/openings.json'),
    // The names are worth showing without the predictions
    download('/opening-moves.json').catch((error) => {
      console.warn('No opening predictions:', error);
      return {};
    }),
  ])
    .then(([names, next]) => ({ names, next }))
    .catch((error) => {
      loading = null; // so the next game tries again
      throw error;
    });
  return loading;
}
