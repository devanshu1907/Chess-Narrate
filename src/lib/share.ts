// Puts a whole game in a web address, so a link opens it with no account and nothing stored anywhere
import { Chess } from 'chess.js';
import { playMove, type MoveItem } from './moves';
import type { GameDetails, PgnGame, Side } from './pgn';
import { MAX_NAME, packBoard, SIDES, unpackBoard, type Played } from './preview';
import { CLASSIC_ID } from './styleId';

const DIGITS = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';
const RESULTS = { '1-0': '1', '0-1': '0', '1/2-1/2': 'h' } as const;
const START = new Chess().fen();

export interface SharedGame extends PgnGame {
  side: Side | null; // whose fans the commentators are
  style: string | null; // how they tell it. Not checked: it can be one we no longer have.
}

// The legal moves in an order that depends only on the position. Links already sent rely on it, so never change it.
const choices = (chess: Chess) =>
  chess
    .moves({ verbose: true })
    .map(({ san, from, to, promotion }) => ({ san, from, to, promotion, key: from + to + (promotion ?? '') }))
    .sort((a, b) => (a.key < b.key ? -1 : 1));

// Each move is its place among the legal moves: one character, with a "-" in front for every 62 it skips
function packMoves(startFen: string, moves: { san: string }[]): string {
  const chess = new Chess(startFen);
  return moves
    .map(({ san }) => {
      const index = choices(chess).findIndex((choice) => choice.san === san);
      if (index < 0) throw new Error(`Can't share the move ${san}`);
      chess.move(san);
      return '-'.repeat(Math.floor(index / DIGITS.length)) + DIGITS[index % DIGITS.length];
    })
    .join('');
}

function unpackMoves(startFen: string, packed: string): MoveItem[] {
  if (!/^(?:-*[0-9A-Za-z])+$/.test(packed)) throw new Error('Not a shared game');
  const chess = new Chess(startFen);
  return packed.match(/-*[0-9A-Za-z]/g)!.map((code) => {
    const choice = choices(chess)[(code.length - 1) * DIGITS.length + DIGITS.indexOf(code.at(-1)!)];
    if (!choice) throw new Error('Not a shared game');
    return playMove(chess, choice);
  });
}

// The part of the address after "?". Clock times are left out, because they would make it several times longer.
export function packGame(startFen: string, moves: { san: string }[], details?: GameDetails | null, side?: Side | null, style?: string): string {
  const query = new URLSearchParams({ m: packMoves(startFen, moves) });
  if (startFen !== START) query.set('f', startFen.replaceAll(' ', '_'));
  if (details) {
    query.set('w', details.white.name.slice(0, MAX_NAME));
    query.set('b', details.black.name.slice(0, MAX_NAME));
    if (details.white.rating) query.set('wr', details.white.rating);
    if (details.black.rating) query.set('br', details.black.rating);
    if (details.result) query.set('r', RESULTS[details.result]);
  }
  if (side) query.set('s', SIDES[side]);
  if (style && style !== CLASSIC_ID) query.set('v', style);
  return query.toString();
}

// Throws if the link was cut short or changed
export function unpackGame(search: string): SharedGame {
  const query = new URLSearchParams(search);
  const startFen = new Chess(query.get('f')?.replaceAll('_', ' ') ?? START).fen();
  const moves = unpackMoves(startFen, query.get('m') ?? '');

  const rating = (key: string) => query.get(key)?.match(/^\d{1,4}$/)?.[0];
  const white = query.get('w')?.slice(0, MAX_NAME);
  const black = query.get('b')?.slice(0, MAX_NAME);
  const side = (Object.keys(SIDES) as Side[]).find((name) => SIDES[name] === query.get('s')) ?? null;
  const style = query.get('v');
  if (!white || !black) return { startFen, moves, details: null, side, style };
  return {
    startFen,
    moves,
    side,
    style,
    details: {
      white: { name: white, rating: rating('wr') },
      black: { name: black, rating: rating('br') },
      result: (Object.keys(RESULTS) as (keyof typeof RESULTS)[]).find((result) => RESULTS[result] === query.get('r')),
    },
  };
}

// The link to send. It also holds the position for its preview: the one before turningPoint, if the analysis found it.
export function shareLink(
  origin: string,
  { startFen, moves }: { startFen: string; moves: Played[] },
  details: GameDetails | null,
  side: Side | null,
  turningPoint?: number,
  style?: string,
): string {
  return `${origin}/g/?${packGame(startFen, moves, details, side, style)}&p=${packBoard(startFen, moves, turningPoint)}`;
}

// What the board shows before a shared game is played: the turning point if the link holds it, or else the middle of
// the game. Not the end, which would give it away.
export function greetingFen({ startFen, moves }: PgnGame, search: string): string {
  const packed = new URLSearchParams(search).get('p');
  const placement = unpackBoard(packed)?.toMove ? packed!.split('.')[0].replaceAll('-', '/') : null;
  const positions = [startFen, ...moves.map(({ fen }) => fen)];
  return positions.find((fen) => fen.split(' ')[0] === placement) ?? positions[Math.floor(moves.length / 2)];
}
