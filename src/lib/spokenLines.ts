// Tells whether a sentence is one the commentators could say, so that nobody can have the voices on our server
// read out something else at our cost.
import { FANS } from '../data/fanLines';
import { ANALYST, CALLER, LESSONS, YOUR_MOVE } from '../data/lines';
import { NARRATOR } from '../data/narratorLines';
import { RADIO } from '../data/radioLines';
import { LONGEST_LINE } from './check';
import type { Blank } from './commentary';

const SIDE = '(?:White|Black)';
const PIECE = '(?:pawn|knight|bishop|rook|queen|king)';
const SQUARE = '[a-h][1-8]';
const PLACED = `${PIECE} on ${SQUARE}`;
const NUMBER = '\\d{1,3}';
const POINTS = `${NUMBER} points?`;

const FEW = '(?:a|two|three|four|five|six|seven|eight|nine|ten) (?:pawn|knight|bishop|rook|queen)s?';

// The last row is only for the radio
const BLANK: Record<Blank | 'Side' | 'number' | 'square' | 'army', string> = {
  call: `(?:${SIDE} castles (?:kingside|queenside)|(?:Pawn|Knight|Bishop|Rook|Queen|King) (?:to|takes) ${SQUARE}(?: en passant)?(?: and becomes a ${PIECE})?)`,
  Mover: SIDE, Other: SIDE, Leader: SIDE,
  captured: PIECE, promoted: PIECE,
  loose: PLACED, taker: PLACED, unguarded: PLACED, prey: PLACED, hunter: PLACED, forker: PLACED,
  pinned: PLACED, pinner: PLACED, skewerer: PLACED, front: PLACED, behind: PLACED,
  targets: `the ${PLACED}(?:, the ${PLACED}){0,6}(?: and the ${PLACED})?`,
  before: NUMBER, after: NUMBER, chance: NUMBER, otherChance: NUMBER,
  lead: POINTS, deficit: POINTS,
  clock: `(?:less than a second|${NUMBER} seconds?)`,
  Side: SIDE, number: NUMBER, square: SQUARE, army: `(?:only the king left|${FEW}(?:, ${FEW}){0,3}(?: and ${FEW})?)`,
};

const toPattern = (line: string) =>
  new RegExp(`^${line.split(/\{(\w+)\}/).map((part, i) => (i % 2 ? BLANK[part as keyof typeof BLANK] : part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))).join('')}$`);

const allLines = (set: object | string): string[] =>
  typeof set === 'string' ? [set] : Object.values(set).flatMap(allLines);

const PATTERNS = allLines([CALLER, ANALYST, FANS, YOUR_MOVE, RADIO, LESSONS, NARRATOR]).map(toPattern);

export const isOurLine = (text: string) => text.length <= LONGEST_LINE && PATTERNS.some((pattern) => pattern.test(text));
