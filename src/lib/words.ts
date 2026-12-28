// The words for pieces, sides, moves and numbers, and how they go into a line's {blanks}.
// A style in another language brings its own (see lib/style.ts).
import type { Color, PieceSymbol } from 'chess.js';
import type { Facts, PieceAt } from './facts';

export const ENGLISH = {
  white: 'White',
  black: 'Black',
  // In a move | in the middle of a sentence | one | more than one
  pawn: 'pawn | pawn | a pawn | pawns',
  knight: 'knight | knight | a knight | knights',
  bishop: 'bishop | bishop | a bishop | bishops',
  rook: 'rook | rook | a rook | rooks',
  queen: 'queen | queen | a queen | queens',
  king: 'king | king | a king | kings',
  placed: '{piece} on {square}',
  listed: 'the {piece}',
  and: 'and',
  move: '{Piece} to {square}',
  take: '{Piece} takes {square}',
  enPassant: '{call} en passant',
  becomes: '{call} and becomes {piece}',
  castleKingside: '{Side} castles kingside',
  castleQueenside: '{Side} castles queenside',
  onePoint: '1 point',
  points: '{count} points',
  noTime: 'less than a second',
  oneSecond: '1 second',
  seconds: '{count} seconds',
  numbers: 'two | three | four | five | six | seven | eight | nine | ten',
  onlyKing: 'only the king left',
  ordinals: 'second | third | fourth | fifth | sixth | seventh | eighth | ninth | tenth', // for games
};
export type Words = typeof ENGLISH;

const NAMES = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' } as const;
const FORMS = ['bare', 'inSentence', 'one', 'many'] as const;

const split = (text: string) => text.split('|').map((part) => part.trim());
const flip = (name: string) => (/^[a-z]/.test(name) ? name[0].toUpperCase() : name[0].toLowerCase()) + name.slice(1);
const capital = (text: string) => text[0].toUpperCase() + text.slice(1);

// {loose} and {Loose} are the same blank, but the second one starts with a capital.
// Null if a blank has nothing to go in it.
export function fillLine(line: string, blanks: Partial<Record<string, string>>): string | null {
  let isComplete = true;
  const text = line.replace(/\{(\w+)\}/g, (_, name: string) => {
    const value = blanks[name] ?? blanks[flip(name)];
    if (value === undefined) isComplete = false;
    return value ? (/^[A-Z]/.test(name) ? capital(value) : value) : '';
  });
  return isComplete ? text : null;
}

// For lines whose blanks are always known
export const fill = (line: string, blanks: Record<string, string>) => fillLine(line, blanks) ?? line;

export const sideWord = (color: Color, words: Words) => (color === 'w' ? words.white : words.black);

export const pieceWord = (type: PieceSymbol, form: (typeof FORMS)[number], words: Words) =>
  split(words[NAMES[type]])[FORMS.indexOf(form)];

// "knight on f7"
export const placed = ({ type, square }: PieceAt, words: Words) =>
  fill(words.placed, { piece: pieceWord(type, 'inSentence', words), square });

// "one, two and three"
export const join = (parts: string[], words: Words) =>
  parts.length > 1 ? `${parts.slice(0, -1).join(', ')} ${words.and} ${parts.at(-1)}` : parts[0];

// "the king on e8 and the rook on a8"
export const listOf = (pieces: PieceAt[], words: Words) =>
  join(pieces.map((piece) => fill(words.listed, { piece: placed(piece, words) })), words);

// "two rooks"
export const countOf = (type: PieceSymbol, count: number, words: Words) =>
  count === 1 ? pieceWord(type, 'one', words) : `${split(words.numbers)[count - 2]} ${pieceWord(type, 'many', words)}`;

// "third". Nothing for 1 or for more than 10.
export const ordinalOf = (count: number, words: Words): string | undefined => split(words.ordinals)[count - 2];

export const pointsOf = (count: number, words: Words) => (count === 1 ? words.onePoint : fill(words.points, { count: String(count) }));

export function timeLeft(clock: number, words: Words) {
  const seconds = Math.floor(clock);
  return seconds < 1 ? words.noTime : seconds === 1 ? words.oneSecond : fill(words.seconds, { count: String(seconds) });
}

// The move as a commentator says it: "Knight takes f7", "White castles kingside"
export function readAloud(facts: Facts, words: Words = ENGLISH) {
  const { moved, captured, castled, promoted } = facts;
  if (castled) return fill(castled === 'kingside' ? words.castleKingside : words.castleQueenside, { side: sideWord(moved.color, words) });
  const piece = pieceWord(promoted ? 'p' : moved.type, 'bare', words);
  let call = fill(captured ? words.take : words.move, { piece, square: moved.square });
  if (captured && captured.square !== moved.square) call = fill(words.enPassant, { call });
  if (promoted) call = fill(words.becomes, { call, piece: pieceWord(moved.type, 'one', words) });
  return call;
}
