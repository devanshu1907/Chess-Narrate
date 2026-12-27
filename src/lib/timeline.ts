// How long everything in a broadcast takes. Quiet moves fly past, and there is a silence before each big one.
import type { BeatGame } from './beats';
import type { Commentary } from './commentary';

export interface Step {
  before: number; // milliseconds to wait before the move is played
  after: number; // and after the commentators are done with it
  moment?: Commentary; // what they say. Quiet moves have nothing.
}

// About how long a line takes to say, or to read when the voices are off
export const talkTime = (text: string) => 700 + 62 * text.length;

const SHORTEST_PAUSE = 900;
const LONGEST_PAUSE = 2200;
const BIG = 50; // points of winning chance (and bonuses) that earn the longest pause
const AFTER = 600;

// A game should last about two and a half minutes at 40 moves, and hardly more however long it is
const PER_HALF_MOVE = 1900;
const LONGEST_GAME = 170_000;
const FASTEST = 700; // any quicker is hard to follow
const QUIET_TIME = 60_000; // but in a very long game the quiet moves together take no longer than this
const SLOWEST = 1500;

const momentTime = ({ caller, analyst }: Commentary, before: number) =>
  before + talkTime(caller) + talkTime(analyst) + AFTER;

export function buildTimeline(game: BeatGame, commentary: Commentary[]): Step[] {
  const pauseFor = ({ score }: Commentary) =>
    SHORTEST_PAUSE + (LONGEST_PAUSE - SHORTEST_PAUSE) * Math.min(1, score / BIG);
  const moments = new Map(commentary.map((moment) => [moment.index, moment]));

  // The quiet moves share the time the big ones leave over
  const talking = commentary.reduce((sum, moment) => sum + momentTime(moment, pauseFor(moment)), 0);
  const target = Math.min(LONGEST_GAME, game.moves.length * PER_HALF_MOVE);
  const quietMoves = game.moves.length - commentary.length;
  const fastest = Math.min(FASTEST, QUIET_TIME / Math.max(1, quietMoves));
  const quiet = Math.min(SLOWEST, Math.max(fastest, (target - talking) / Math.max(1, quietMoves)));

  return game.moves.map((_, index) => {
    const moment = moments.get(index);
    return moment ? { before: pauseFor(moment), after: AFTER, moment } : { before: quiet, after: 0 };
  });
}

// In milliseconds, without the time a viewer takes over their own move
export const timelineLength = (steps: Step[]) =>
  steps.reduce((sum, { before, after, moment }) => sum + (moment ? momentTime(moment, before) : before + after), 0);
