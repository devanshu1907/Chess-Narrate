import { Chess } from 'chess.js';
import { playMove, type MoveItem } from './moves';

export type Side = 'white' | 'black';

export interface Player {
  name: string;
  rating?: string;
}

export interface GameDetails {
  white: Player;
  black: Player;
  result?: '1-0' | '0-1' | '1/2-1/2'; // left out for an unfinished game
  startClock?: number; // seconds each side starts with
}

export interface PgnGame {
  startFen: string;
  moves: MoveItem[];
  details: GameDetails | null; // null if the text is only moves
}

export const sideName = (side: Side, details: GameDetails | null) => details?.[side].name ?? (side === 'white' ? 'White' : 'Black');

// A PGN we can't show. Its message is written for the visitor.
export class PgnError extends Error {}

// [%clk 0:04:53.6], as both Chess.com and Lichess write it after each move
function readClock(comment = ''): number | undefined {
  const clock = comment.match(/\[%clk\s+(\d+):(\d+):(\d+(?:\.\d+)?)\]/);
  return clock ? Number(clock[1]) * 3600 + Number(clock[2]) * 60 + Number(clock[3]) : undefined;
}

// 293.6 becomes "4:53"
export function formatClock(seconds: number): string {
  const whole = Math.floor(seconds);
  const hours = Math.floor(whole / 3600);
  const minutes = Math.floor(whole / 60) % 60;
  const rest = String(whole % 60).padStart(2, '0');
  return hours ? `${hours}:${String(minutes).padStart(2, '0')}:${rest}` : `${minutes}:${rest}`;
}

function readDetails(headers: Record<string, string>, hasClocks: boolean): GameDetails | null {
  const player = (color: 'White' | 'Black'): Player => {
    const name = headers[color]?.trim();
    const rating = headers[`${color}Elo`]?.trim();
    return {
      name: name && name !== '?' ? name : color,
      rating: rating && /^[1-9]\d*$/.test(rating) ? rating : undefined, // unrated players get "?", "-" or "0"
    };
  };
  const white = player('White');
  const black = player('Black');
  const result = (['1-0', '0-1', '1/2-1/2'] as const).find((r) => r === headers.Result);
  if (white.name === 'White' && black.name === 'Black' && !result && !hasClocks) return null;

  // "300" or "300+3". Daily games ("1/86400") have no clock to start from.
  const startClock = headers.TimeControl?.match(/^(\d+)(?:\+\d+)?$/)?.[1];
  return { white, black, result, startClock: startClock ? Number(startClock) : undefined };
}

// Reads one game. Throws a PgnError if it can't be shown.
export function readPgn(pgn: string): PgnGame {
  const variant = pgn.match(/^\s*\[Variant\s+"([^"]*)"\]/im)?.[1];
  if (variant && !/^(standard|chess|from position)$/i.test(variant)) {
    throw new PgnError(`This is a ${variant} game. Only standard chess works here for now.`);
  }

  const chess = new Chess();
  try {
    chess.loadPgn(pgn);
  } catch (error) {
    const move = error instanceof Error && error.message.match(/^Invalid move in PGN: (.+)$/)?.[1];
    throw new PgnError(move
      ? `"${move}" isn't a legal move in this game. Check it for a typo.`
      : "This game couldn't be read. Check that all of it was copied.");
  }
  const history = chess.history({ verbose: true });
  if (history.length === 0) throw new PgnError('This game has no moves.');

  const comments = new Map(chess.getComments().map(({ fen, comment }) => [fen, comment]));
  const startFen = history[0].before;
  const replay = new Chess(startFen);
  const moves = history.map((m) => {
    const move = playMove(replay, m.san);
    const clock = readClock(comments.get(move.fen));
    return clock === undefined ? move : { ...move, clock };
  });

  return { startFen, moves, details: readDetails(chess.getHeaders(), moves.some((m) => m.clock !== undefined)) };
}
