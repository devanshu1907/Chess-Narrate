// Turns the big moments into two lines each: the caller's and the analyst's. The words are in data/lines.ts,
// and in data/fanLines.ts for commentators who cheer for one side.
// Everything said comes from the fact sheet, the clock or the engine's scores. If a blank can't be filled,
// the line isn't used.
import type { Color } from 'chess.js';
import { FANS, type LineSet } from '../data/fanLines';
import { ANALYST, CALLER, type AnalystTopic, type CallerTopic } from '../data/lines';
import { findBeats, type Beat, type BeatGame } from './beats';
import { moveFacts, type AttackedPiece, type Facts, type PieceAt } from './facts';
import { gradeMove, isWhiteToMove, winChance } from './grade';
import { VALUE } from './moves';
import type { Side } from './pgn';

export interface Commentary extends Beat {
  caller: string;
  analyst: string;
}

export const BLANKS = [
  'call', // the move read aloud
  'Mover', 'Other', // "White" or "Black"
  'captured', 'promoted', // just the piece, like "knight"
  // The rest of the pieces come with their square, like "knight on f7"
  'loose', 'taker', // the mover's piece that can be won, and what can take it
  'unguarded', // the same as loose, but only if nobody defends it
  'prey', 'hunter', // the other side's undefended piece, and what attacks it
  'forker', 'targets',
  'pinned', 'pinner',
  'skewerer', 'front', 'behind',
  'before', 'after', 'chance', 'otherChance', // winning chances. chance is the same number as after.
  'Leader', 'lead', 'deficit', // material. deficit is only there if the mover is behind.
  'clock', // only in time trouble
] as const;
export type Blank = (typeof BLANKS)[number];
type Blanks = Partial<Record<Blank, string>>;

const PIECE = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' };
const SIDE: Record<Color, string> = { w: 'White', b: 'Black' };

const named = ({ type, square }: PieceAt) => `${PIECE[type]} on ${square}`;
const points = (count: number) => (count === 1 ? '1 point' : `${count} points`);
const isWorth = (piece: PieceAt) => VALUE[piece.type];

function list(pieces: PieceAt[]) {
  const names = pieces.map((piece) => `the ${named(piece)}`);
  return names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names.at(-1)}` : names[0];
}

// The move as a commentator says it: "Knight takes f7", "White castles kingside"
export function readAloud(facts: Facts) {
  if (facts.castled) return `${SIDE[facts.moved.color]} castles ${facts.castled}`;
  const piece = facts.promoted ? 'pawn' : PIECE[facts.moved.type];
  const isEnPassant = facts.captured && facts.captured.square !== facts.moved.square;
  return piece[0].toUpperCase() + piece.slice(1)
    + (facts.captured ? ' takes ' : ' to ') + facts.moved.square
    + (isEnPassant ? ' en passant' : '')
    + (facts.promoted ? ` and becomes a ${PIECE[facts.moved.type]}` : '');
}

// What the other side wins by taking this, at least on the first trade
const lossOf = (target: AttackedPiece) =>
  isWorth(target) - (target.defenders.length ? isWorth(target.attackers[0]) : 0);

// The mover's piece that costs the most if it's taken. Null if the move won at least as much itself.
export function findLoose(facts: Facts): AttackedPiece | null {
  const taken = facts.captured ? isWorth(facts.captured) : 0;
  return facts.attacked
    .filter((target) => target.color === facts.moved.color && target.type !== 'p' && lossOf(target) > taken)
    .sort((a, b) => lossOf(b) - lossOf(a))[0] ?? null;
}

// Never 0 or 100, because nothing is certain until it's checkmate
const percent = (chance: number) => Math.min(99, Math.max(1, Math.round(chance)));

function timeLeft(clock: number) {
  const seconds = Math.floor(clock);
  return seconds < 1 ? 'less than a second' : seconds === 1 ? '1 second' : `${seconds} seconds`;
}

function describe(beat: Beat, game: BeatGame) {
  const move = game.moves[beat.index];
  const fenBefore = beat.index === 0 ? game.startFen : game.moves[beat.index - 1].fen;
  const facts = moveFacts(fenBefore, move.san);
  const { quality, lost } = gradeMove(beat.index, game)!; // findBeats only returns graded moves
  const has = (reason: Beat['reasons'][number]) => beat.reasons.includes(reason);

  const mover = facts.moved.color;
  const other = mover === 'w' ? 'b' : 'w';
  const chanceAt = (fen: string) => {
    const white = winChance(game.evalCache[fen]);
    return percent(isWhiteToMove(fenBefore) ? white : 100 - white);
  };
  const before = chanceAt(fenBefore);
  const after = chanceAt(move.fen);

  const loose = findLoose(facts);
  const prey = facts.attacked
    .filter((target) => target.color === other && target.type !== 'p' && !target.defenders.length)
    .sort((a, b) => isWorth(b) - isWorth(a))[0];
  const fork = facts.tactics.find((tactic) => tactic.kind === 'fork');
  const pins = facts.tactics.filter((tactic) => tactic.kind === 'pin');
  const pin = pins.find(({ by }) => by.square === facts.moved.square) ?? pins[0];
  const skewer = facts.tactics.find((tactic) => tactic.kind === 'skewer');
  const { leader, lead } = facts.material;

  const blanks: Blanks = {
    call: readAloud(facts),
    Mover: SIDE[mover],
    Other: SIDE[other],
    captured: facts.captured && PIECE[facts.captured.type],
    promoted: facts.promoted ? PIECE[facts.moved.type] : undefined,
    loose: loose ? named(loose) : undefined,
    taker: loose ? named(loose.attackers[0]) : undefined,
    unguarded: loose && !loose.defenders.length ? named(loose) : undefined,
    prey: prey && named(prey),
    hunter: prey && named(prey.attackers[0]),
    forker: fork && named(fork.by),
    targets: fork && list(fork.targets),
    pinned: pin && named(pin.pinned),
    pinner: pin && named(pin.by),
    skewerer: skewer && named(skewer.by),
    front: skewer && named(skewer.front),
    behind: skewer && named(skewer.behind),
    before: String(before),
    after: String(after),
    chance: String(after),
    otherChance: String(100 - after),
    Leader: leader ? SIDE[leader] : undefined,
    lead: leader ? points(lead) : undefined,
    deficit: leader === other ? points(lead) : undefined,
    clock: has('time_trouble') && move.clock !== undefined ? timeLeft(move.clock) : undefined,
  };

  // The best thing to talk about comes first
  const isError = ['dubious', 'mistake', 'blunder'].includes(quality);
  const caller: [CallerTopic, boolean][] = [
    ['checkmate', facts.ending === 'checkmate'],
    ['stalemate', facts.ending === 'stalemate'],
    ['turningPoint', has('turning_point')],
    ['blunder', quality === 'blunder'],
    ['slip', isError && quality !== 'blunder'],
    ['sacrifice', has('sacrifice')],
    ['promotion', facts.promoted],
    ['onlyMove', has('only_move')],
    ['castle', !!facts.castled],
    ['check', facts.isCheck],
    ['capture', !!facts.captured],
    ['plain', true],
  ];
  const analyst: [AnalystTopic, boolean][] = [
    ['checkmate', facts.ending === 'checkmate'],
    ['stalemate', facts.ending === 'stalemate'],
    ['hanging', isError],
    // Praising a fork that threw the game away would only confuse people
    ['fork', !isError],
    ['skewer', !isError],
    ['pin', !isError],
    ['sacrifice', has('sacrifice')],
    ['timeTrouble', has('time_trouble')],
    ['fall', isError],
    ['forced', !!move.isOnlyMove],
    ['onlyMove', has('only_move')],
    ['threat', !isError],
    ['rise', lost <= -5],
    ['material', !!facts.captured || facts.promoted],
    ['level', !!facts.captured && !leader],
    ['chances', true],
  ];
  const trueOnes = <T,>(topics: [T, boolean][]) => topics.filter(([, isTrue]) => isTrue).map(([topic]) => topic);
  return { mover, blanks, caller: trueOnes(caller), analyst: trueOnes(analyst) };
}

// Null if a blank has nothing to go in it
export function fillLine(line: string, blanks: Blanks): string | null {
  let isComplete = true;
  const text = line.replace(/\{(\w+)\}/g, (_, blank: Blank) => {
    const value = blanks[blank];
    if (value === undefined) isComplete = false;
    return value ?? '';
  });
  return isComplete ? text : null;
}

// A number that depends only on the moves, so a game always sounds the same but two games don't sound alike
const seedOf = (game: BeatGame) =>
  [...game.moves.map(({ san }) => san).join(' ')].reduce((hash, char) => (hash * 31 + char.charCodeAt(0)) >>> 0, 7);

const NEUTRAL: LineSet = { caller: CALLER, analyst: ANALYST };

// The moments of a game with what the commentators say about them. No line is used twice.
// With a side, they are its fans: the same moments and the same facts, in other words.
// Like findBeats, it leaves out moves the engine hasn't scored, so ask when the analysis is done.
export function commentate(game: BeatGame, side: Side | null = null): Commentary[] {
  const seed = seedOf(game);
  const used = new Set<string>();

  const say = <T extends string>(lines: Record<T, string[]>, topics: T[], blanks: Blanks): string => {
    for (const topic of topics) {
      const ready = lines[topic].flatMap((line) => {
        const text = used.has(line) ? null : fillLine(line, blanks);
        return text ? [{ line, text }] : [];
      });
      if (!ready.length) continue;
      const { line, text } = ready[(seed + used.size) % ready.length];
      used.add(line);
      return text;
    }
    // Can't happen while the last topic has a line for each of the ten moments, which a test checks
    throw new Error('The commentators ran out of lines.');
  };

  return findBeats(game).map((beat) => {
    const { mover, blanks, caller, analyst } = describe(beat, game);
    const lines = !side ? NEUTRAL : side[0] === mover ? FANS.ours : FANS.theirs;
    return { ...beat, caller: say(lines.caller, caller, blanks), analyst: say(lines.analyst, analyst, blanks) };
  });
}
