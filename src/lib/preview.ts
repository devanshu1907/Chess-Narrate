// What a chat app shows for a shared game: the words, and which position to draw. A server function reads this
// (functions/g/index.ts), so there is no chess.js in here. Replaying a game would take far longer than it may run.
import type { Side } from './pgn';

export const SIDES = { white: 'w', black: 'b' } as const;
export const MAX_NAME = 40;

export interface PreviewBoard {
  squares: string[]; // 64 of them from a8 to h1: a piece like "N" or "n", or "" for none
  lastMove: number[]; // the squares it went from and to
  toMove: Side | null; // only at the turning point, where there is something to find
}

export interface Played {
  san: string;
  from: string;
  to: string;
  fen: string; // the position after the move
}

// The position just before the turning point, where the broadcast hands over the board. Without one, the final position.
// It goes in the link because the server has no engine to find it, like "4kb1r-p2n1ppp-...-2KR4.f6d7.w"
export function packBoard(startFen: string, moves: Played[], turningPoint?: number): string {
  const last = moves[(turningPoint ?? moves.length) - 1];
  const [placement, turn] = (last?.fen ?? startFen).split(' ');
  return [placement.replaceAll('/', '-'), last ? last.from + last.to : '', turningPoint === undefined ? '' : turn].join('.');
}

const squareIndex = (square: string) => (8 - Number(square[1])) * 8 + square.charCodeAt(0) - 97;

// Null if the link has none, or it was changed
export function unpackBoard(packed: string | null): PreviewBoard | null {
  const [, placement, move, turn] = packed?.match(/^([pnbrqk1-8-]{15,71})\.((?:[a-h][1-8]){2})?\.([wb])?$/i) ?? [];
  if (!placement) return null;
  const ranks = placement.split('-').map((rank) => [...rank.replace(/\d/g, (count) => ' '.repeat(Number(count)))]);
  if (ranks.length !== 8 || ranks.some((rank) => rank.length !== 8)) return null;
  return {
    squares: ranks.flat().map((piece) => piece.trim()),
    lastMove: move ? [squareIndex(move.slice(0, 2)), squareIndex(move.slice(2))] : [],
    toMove: turn === 'w' ? 'white' : turn === 'b' ? 'black' : null,
  };
}

export function readPreview(query: URLSearchParams) {
  const name = (key: string) => query.get(key)?.slice(0, MAX_NAME).trim() || null;
  const side = (Object.keys(SIDES) as Side[]).find((option) => SIDES[option] === query.get('s')) ?? null;
  return { white: name('w'), black: name('b'), side, board: unpackBoard(query.get('p')) };
}

// The tags for the page's <head>. Anything left out keeps what the page already says.
export function previewTags(url: URL): Record<string, string> {
  const { white, black, side, board } = readPreview(url.searchParams);
  const tags: Record<string, string> = { 'og:url': url.href }; // some apps fetch this address instead of the one pasted

  if (white && black) {
    const fans = side && { white, black }[side];
    tags['og:title'] = `${white} v ${black}`;
    tags['og:description'] = fans
      ? `Two commentators call this chess game, and they are cheering for ${fans}.`
      : 'Two commentators call this chess game, move by move.';
  }
  if (board) {
    const image = new URL('/og', url);
    for (const key of ['p', 'w', 'b', 's']) {
      const value = url.searchParams.get(key);
      if (value) image.searchParams.set(key, value);
    }
    tags['og:image'] = image.href;
    tags['og:image:width'] = '800'; // as drawn in previewImage.ts
    tags['og:image:height'] = '420';
    tags['og:image:alt'] = board.toMove
      ? `The board just before the turning point, with ${board.toMove === 'white' ? 'White' : 'Black'} to move.`
      : 'The final position of the game.';
  }
  for (const key of ['title', 'description', 'image', 'image:alt']) {
    if (tags[`og:${key}`]) tags[`twitter:${key}`] = tags[`og:${key}`];
  }
  return tags;
}
