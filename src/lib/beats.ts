// The moments worth talking about. The commentators slow down for these and let the rest fly past.
import { ERRORS, gradeMove, isWhiteToMove, STILL_IN_IT, winChance, type GradedGame, type GradedMove } from './grade';

export type Reason =
  | 'turning_point' // the error that gave up the most winning chance
  | 'swing' // the winning chances jumped
  | 'sacrifice'
  | 'only_move' // anything else would have been a blunder
  | 'time_trouble'
  | 'checkmate';

export interface Beat {
  index: number; // which half-move, counting from 0
  score: number; // how much it matters: points of winning chance, plus the bonuses below
  reasons: Reason[];
}

export interface BeatGame extends GradedGame {
  moves: (GradedMove & {
    clock?: number; // seconds left after the move
    offered?: number; // what a sacrifice gives up, in pawns
  })[];
  startClock?: number; // seconds each side started with
}

export const MAX_BEATS = 10;

// In points of winning chance, so they weigh against a swing
const WORTH_IT = 5; // the least a moment needs, which is also what an inaccuracy costs
const SACRIFICE = 6;
const PER_PAWN_OFFERED = 2; // so a queen counts for more than a knight
const ONLY_MOVE = 8;
const CHECKMATE = 20;
const TIME_TROUBLE = 4; // less than WORTH_IT: a short clock makes a moment bigger, but isn't one by itself

// Famous openings give something up on purpose, like the pawn in the King's Gambit. The engine calls that an
// inaccuracy, but it's no moment. A real mistake or a blunder in a known opening still is.
const isBookSlip = (index: number, quality: string, { bookMoves = 0 }: GradedGame) => index < bookMoves && quality === 'dubious';

// The error that gave up the most winning chance, or null if nobody has made one
export function turningPoint(game: GradedGame): { index: number; lost: number } | null {
  let worst: { index: number; lost: number } | null = null;
  game.moves.forEach((_, index) => {
    const graded = gradeMove(index, game);
    if (!graded || isBookSlip(index, graded.quality, game)) return;
    if (ERRORS.includes(graded.quality) && graded.lost > (worst?.lost ?? 0)) worst = { index, lost: graded.lost };
  });
  return worst;
}

// Under a tenth of the starting time, or 30 seconds in a long game
export function isShortOfTime(clock: number | undefined, startClock: number | undefined) {
  return clock !== undefined && startClock !== undefined && clock < Math.min(30, startClock / 10);
}

function takesBack({ moves }: GradedGame, index: number) {
  const last = moves[index - 1];
  return !!last?.san.includes('x') && moves[index].san.includes('x') && moves[index].to === last.to;
}

// Some PGNs have clocks but don't say what they started from
export const startClockOf = (game: BeatGame) =>
  game.startClock ?? game.moves.find((move) => move.clock !== undefined)?.clock;

// The biggest moments, in the order they were played. Moves the engine hasn't scored yet are left out,
// so ask again when the analysis is done.
export function findBeats(game: BeatGame): Beat[] {
  const turning = turningPoint(game)?.index;
  const startClock = startClockOf(game);

  const beats = game.moves.flatMap((move, index): Beat[] => {
    const graded = gradeMove(index, game);
    const before = game.evalCache[index === 0 ? game.startFen : game.moves[index - 1].fen];
    const after = game.evalCache[move.fen];
    if (!graded || before === undefined || after === undefined || isBookSlip(index, graded.quality, game)) return [];

    const reasons: Reason[] = [];
    const swing = Math.abs(winChance(after) - winChance(before));
    let score = swing;
    if (index === turning) reasons.push('turning_point');
    else if (swing >= WORTH_IT) reasons.push('swing');
    // A piece given away by mistake is a swing, and one left hanging in a lost position is just lost
    const chance = isWhiteToMove(move.fen) ? 100 - winChance(after) : winChance(after);
    if (move.isSacrifice && !ERRORS.includes(graded.quality) && chance >= STILL_IN_IT) {
      reasons.push('sacrifice');
      score += SACRIFICE + PER_PAWN_OFFERED * (move.offered ?? 0);
    }
    // A move that was the only legal one took no finding, and nor did simply taking back
    if (graded.quality === 'only_move' && !move.isOnlyMove && !takesBack(game, index)) {
      reasons.push('only_move');
      score += ONLY_MOVE;
    }
    if (move.san.endsWith('#')) {
      reasons.push('checkmate');
      score += CHECKMATE;
    }
    if (isShortOfTime(move.clock, startClock)) {
      reasons.push('time_trouble');
      score += TIME_TROUBLE;
    }
    return score >= WORTH_IT ? [{ index, score, reasons }] : [];
  });

  return beats
    .sort((a, b) => Number(b.index === turning) - Number(a.index === turning) || b.score - a.score || a.index - b.index)
    .slice(0, MAX_BEATS)
    .sort((a, b) => a.index - b.index);
}
