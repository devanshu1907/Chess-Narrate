// Tells whether a sentence is one the commentators could say, so that nobody can have the voices on our server
// read out something else at our cost.
import { FANS } from '../data/fanLines';
import { ANALYST, BETTER, CALLER, LESSONS, YOUR_MOVE } from '../data/lines';
import { MEMORY } from '../data/memoryLines';
import { RADIO } from '../data/radioLines';
import { LONGEST_LINE } from './check';
import type { Blank, MemoryBlank } from './commentary';
import type { Style } from './style';

const SIDE = '(?:White|Black)';
const PIECE = '(?:pawn|knight|bishop|rook|queen|king)';
const SQUARE = '[a-h][1-8]';
const PLACED = `${PIECE} on ${SQUARE}`;
const NUMBER = '\\d{1,3}';
const POINTS = `${NUMBER} points?`;

const FEW = '(?:a|two|three|four|five|six|seven|eight|nine|ten) (?:pawn|knight|bishop|rook|queen)s?';

// The last row is only for the radio, and the one before it for the player's earlier games
const BLANK: Record<Blank | MemoryBlank | 'Hung' | 'Side' | 'number' | 'square' | 'army', string> = {
  call: `(?:${SIDE} castles (?:kingside|queenside)|(?:Pawn|Knight|Bishop|Rook|Queen|King) (?:to|takes) ${SQUARE}(?: en passant)?(?: and becomes a ${PIECE})?)`,
  Mover: SIDE, Other: SIDE, Leader: SIDE,
  captured: PIECE, promoted: PIECE,
  loose: PLACED, taker: PLACED, unguarded: PLACED, prey: PLACED, hunter: PLACED, forker: PLACED,
  pinned: PLACED, pinner: PLACED, skewerer: PLACED, front: PLACED, behind: PLACED,
  targets: `the ${PLACED}(?:, the ${PLACED}){0,6}(?: and the ${PLACED})?`,
  before: NUMBER, after: NUMBER, chance: NUMBER, otherChance: NUMBER,
  lead: POINTS, deficit: POINTS,
  clock: `(?:less than a second|${NUMBER} seconds?)`,
  Me: SIDE, hung: 'a (?:knight|bishop|rook|queen)', Hung: 'A (?:knight|bishop|rook|queen)', place: SQUARE, games: NUMBER, wins: NUMBER,
  ordinal: '(?:second|third|fourth|fifth|sixth|seventh|eighth|ninth|tenth)',
  Side: SIDE, number: NUMBER, square: SQUARE, army: `(?:only the king left|${FEW}(?:, ${FEW}){0,3}(?: and ${FEW})?)`,
};

// {Loose} is {loose} with a capital
const patternOf = (blank: string) =>
  BLANK[blank as keyof typeof BLANK]
    ?? BLANK[(blank[0].toLowerCase() + blank.slice(1)) as keyof typeof BLANK]?.replace(PIECE, '(?:Pawn|Knight|Bishop|Rook|Queen|King)')
    ?? BLANK[(blank[0].toUpperCase() + blank.slice(1)) as keyof typeof BLANK];

const toPattern = (line: string) =>
  new RegExp(`^${line.split(/\{(\w+)\}/).map((part, i) => (i % 2 ? patternOf(part) : part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))).join('')}$`);

const allLines = (set: object | string): string[] =>
  typeof set === 'string' ? [set] : Object.values(set).flatMap(allLines);

const knows = (patterns: RegExp[], text: string) => text.length <= LONGEST_LINE && patterns.some((pattern) => pattern.test(text));

const PATTERNS = allLines([CALLER, ANALYST, FANS, MEMORY, YOUR_MOVE, BETTER, RADIO, LESSONS]).map(toPattern);

export const isOurLine = (text: string) => knows(PATTERNS, text);

// The same for the lines a style adds. Only for English ones: the blanks above are in English.
const patternsOf = new WeakMap<Style, RegExp[]>();
export function isLineOf(style: Style, text: string) {
  let patterns = patternsOf.get(style);
  if (!patterns) {
    const { caller, analyst, memory, ask, verdicts, better, lessons, radio } = style;
    patterns = allLines([caller, analyst, memory, ask, verdicts, better, lessons, radio]).map(toPattern);
    patternsOf.set(style, patterns);
  }
  return knows(patterns, text);
}
