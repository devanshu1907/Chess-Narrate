// Turns the big moments into two lines each: the caller's and the analyst's. The words are in data/lines.ts,
// in data/fanLines.ts for commentators who cheer for one side, and in data/styles for the other styles.
// Everything said comes from the fact sheet, the clock or the engine's scores. If a blank can't be filled,
// the line isn't used.
import { FANS } from '../data/fanLines';
import { MEMORY } from '../data/memoryLines';
import type { AnalystTopic, CallerTopic } from '../data/lines';
import { findBeats, type Beat, type BeatGame } from './beats';
import { moveFacts, type AttackedPiece, type Facts, type PieceAt } from './facts';
import { gradeMove, isWhiteToMove, winChance } from './grade';
import type { Memories, Recollection } from './memory';
import { VALUE } from './moves';
import type { Side } from './pgn';
import { CLASSIC, type Style } from './style';
import { fillLine, listOf, ordinalOf, pieceWord, placed, pointsOf, readAloud, sideWord, timeLeft, type Words } from './words';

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
export type MemoryBlank = 'Me' | 'hung' | 'place' | 'ordinal' | 'games' | 'wins'; // see data/memoryLines.ts
type Blanks = Partial<Record<Blank | MemoryBlank, string>>;

const isWorth = (piece: PieceAt) => VALUE[piece.type];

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

function describe(beat: Beat, game: BeatGame, words: Words) {
  const named = (piece: PieceAt) => placed(piece, words);
  const points = (count: number) => pointsOf(count, words);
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
    call: readAloud(facts, words),
    Mover: sideWord(mover, words),
    Other: sideWord(other, words),
    captured: facts.captured && pieceWord(facts.captured.type, 'inSentence', words),
    promoted: facts.promoted ? pieceWord(facts.moved.type, 'inSentence', words) : undefined,
    loose: loose ? named(loose) : undefined,
    taker: loose ? named(loose.attackers[0]) : undefined,
    unguarded: loose && !loose.defenders.length ? named(loose) : undefined,
    prey: prey && named(prey),
    hunter: prey && named(prey.attackers[0]),
    forker: fork && named(fork.by),
    targets: fork && listOf(fork.targets, words),
    pinned: pin && named(pin.pinned),
    pinner: pin && named(pin.by),
    skewerer: skewer && named(skewer.by),
    front: skewer && named(skewer.front),
    behind: skewer && named(skewer.behind),
    before: String(before),
    after: String(after),
    chance: String(after),
    otherChance: String(100 - after),
    Leader: leader ? sideWord(leader, words) : undefined,
    lead: leader ? points(lead) : undefined,
    deficit: leader === other ? points(lead) : undefined,
    clock: has('time_trouble') && move.clock !== undefined ? timeLeft(move.clock, words) : undefined,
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

// A number that depends only on the moves, so a game always sounds the same but two games don't sound alike
const seedOf = (game: BeatGame) =>
  [...game.moves.map(({ san }) => san).join(' ')].reduce((hash, char) => (hash * 31 + char.charCodeAt(0)) >>> 0, 7);

const MOST_MEMORIES = 2; // in one game, or they'd talk about nothing else

// Which moment brings up which memory. One about a move waits for that move, and the others take a calm moment.
function placeMemories(beats: Beat[], recollections: Recollection[]) {
  const placed = new Map<number, Recollection>();
  const isTold = (topics: Recollection['topic'][]) => [...placed.values()].some(({ topic }) => topics.includes(topic));
  for (const memory of recollections) {
    if (placed.size >= MOST_MEMORIES) break;
    if (isTold([memory.topic])) continue;
    if (memory.topic === 'record' && placed.size) continue; // only if there is nothing better
    const free = beats.filter(({ index }) => !placed.has(index));
    const isCalm = ({ reasons }: Beat) => !reasons.some((reason) => reason === 'turning_point' || reason === 'checkmate');
    const beat = memory.index !== undefined ? free.find(({ index }) => index === memory.index)
      : free.find(isCalm) ?? (memory.topic === 'record' ? free[0] : undefined);
    if (beat) placed.set(beat.index, memory);
  }
  return placed;
}

const memoryBlanks = ({ hanging, count, games, wins }: Recollection, side: Side, words: Words): Blanks => ({
  Me: sideWord(side[0] as 'w' | 'b', words),
  hung: hanging && pieceWord(hanging.piece, 'one', words),
  place: hanging?.square,
  ordinal: count === undefined ? undefined : ordinalOf(count, words),
  games: games?.toString(),
  wins: wins?.toString(),
});

// The moments of a game with what the commentators say about them. No line is used twice.
// With a side, they are its fans: the same moments and the same facts, in other words. Only the classic style has fans.
// With memories, the analyst also brings up earlier games of one of the players.
// Like findBeats, it leaves out moves the engine hasn't scored, so ask when the analysis is done.
export function commentate(game: BeatGame, side: Side | null = null, style: Style = CLASSIC, memories: Memories | null = null): Commentary[] {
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

  const beats = findBeats(game);
  // One that can't be said, like an eleventh time, makes room for the next
  const canSay = (memory: Recollection) => memory.count === undefined || !!ordinalOf(memory.count, style.words);
  const remembered = placeMemories(beats, memories?.recollections.filter(canSay) ?? []);
  const memoryLines = style !== CLASSIC ? style.memory : side && side === memories?.side ? MEMORY.ours : MEMORY.neutral;

  return beats.map((beat) => {
    const { mover, blanks, caller, analyst } = describe(beat, game, style.words);
    const lines = !side || style !== CLASSIC ? style : side[0] === mover ? FANS.ours : FANS.theirs;
    const memory = remembered.get(beat.index);
    return {
      ...beat,
      caller: say(lines.caller, caller, blanks),
      analyst: memory ? say(memoryLines, [memory.topic], memoryBlanks(memory, memories!.side, style.words)) : say(lines.analyst, analyst, blanks),
    };
  });
}
