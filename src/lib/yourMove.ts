// The moments when the commentators stop and the viewer plays
import { Chess } from 'chess.js';
import type { YOUR_MOVE } from '../data/lines';
import type { Beat, BeatGame } from './beats';
import { moveFacts } from './facts';
import { betterMove, isWhiteToMove, winChance } from './grade';
import { CLASSIC, type Style } from './style';
import { fill, readAloud, sideWord } from './words';

export type Verdict = keyof typeof YOUR_MOVE.verdicts;

const MAX_STOPS = 2;
const APART = 4; // half-moves between two stops, or it feels like a test
const A_GOOD_MOVE = 5; // points of winning chance a move may cost, which is less than an inaccuracy

// Before the turning point, where the viewer can do better than the player did. And before the
// biggest moment that a player got right, so there is also something to find.
// A quick search can only see some problems a move later. If the turning point was the engine's own choice,
// nobody could be expected to do better, so it is no place to stop.
export function findStops(beats: Beat[], game: BeatGame): number[] {
  const hasChoice = beats.filter(({ index }) => !game.moves[index].isOnlyMove);
  const isTurning = ({ reasons }: Beat) => reasons.includes('turning_point');
  const turning = hasChoice.find((beat) => isTurning(beat) && !isEngineChoice(game, beat.index, game.moves[beat.index]));
  const found = hasChoice
    .filter(({ reasons }) => reasons.some((reason) => ['sacrifice', 'only_move', 'checkmate'].includes(reason)))
    .sort((a, b) => b.score - a.score);
  const rest = hasChoice.filter((beat) => !isTurning(beat)).sort((a, b) => b.score - a.score);

  const stops: number[] = turning ? [turning.index] : [];
  for (const { index } of found.length || turning ? found : rest) {
    if (stops.length < MAX_STOPS && stops.every((stop) => Math.abs(stop - index) >= APART)) stops.push(index);
  }
  return stops.sort((a, b) => a - b);
}

const positionBefore = (game: BeatGame, index: number) => (index === 0 ? game.startFen : game.moves[index - 1].fen);

export function isEngineChoice(game: BeatGame, index: number, { san, from, to }: { san: string; from: string; to: string }) {
  const promotion = san.match(/=([QRBN])/)?.[1].toLowerCase() ?? '';
  return game.bestMovesCache[positionBefore(game, index)] === from + to + promotion;
}

// The engine's choice before a move, as text like "Qxf7#". Empty if there is none.
export function engineChoice(game: BeatGame, index: number): string {
  const fen = positionBefore(game, index);
  const best = game.bestMovesCache[fen];
  try {
    return best ? new Chess(fen).move({ from: best.slice(0, 2), to: best.slice(2, 4), promotion: best[4] }).san : '';
  } catch {
    return '';
  }
}

export interface Attempt {
  san: string;
  from: string;
  to: string;
  fen: string; // the position after it
}

// The mover's winning chances, from a score that is positive when White is better
const chanceFor = (fenBefore: string, score: number) =>
  isWhiteToMove(fenBefore) ? winChance(score) : 100 - winChance(score);

// score is the engine's for the position after the attempt
export function judgeAttempt(game: BeatGame, index: number, attempt: Attempt, score: number): { verdict: Verdict; chance: number } {
  const fen = positionBefore(game, index);
  const chance = chanceFor(fen, score);
  const lost = chanceFor(fen, game.evalCache[fen]) - chance;
  const isBest = isEngineChoice(game, index, attempt) || attempt.san.endsWith('#');
  const isSame = attempt.san === game.moves[index].san;

  if (isSame) return { verdict: isBest || lost < A_GOOD_MOVE ? 'asPlayed' : 'sameMistake', chance };
  return { verdict: isBest ? 'best' : lost < A_GOOD_MOVE ? 'good' : 'missed', chance };
}

export const isRight = (verdict: Verdict) => verdict !== 'missed' && verdict !== 'sameMistake';

const side = (game: BeatGame, index: number, { words }: Style) => sideWord(isWhiteToMove(positionBefore(game, index)) ? 'w' : 'b', words);
const pick = (lines: string[], index: number) => lines[index % lines.length];

export const askLine = (game: BeatGame, index: number, style: Style = CLASSIC) =>
  fill(pick(style.ask, index), { Mover: side(game, index, style) });

export function verdictLine(
  game: BeatGame,
  index: number,
  attempt: Attempt,
  { verdict, chance }: ReturnType<typeof judgeAttempt>,
  style: Style = CLASSIC,
) {
  return fill(pick(style.verdicts[verdict], index), {
    call: readAloud(moveFacts(positionBefore(game, index), attempt.san), style.words),
    Mover: side(game, index, style),
    chance: String(Math.min(99, Math.max(1, Math.round(chance)))),
  });
}

// The move to show and name before the game goes on. Null if the player's own move was the answer, or close to it.
export function betterAnswer(game: BeatGame, index: number, style: Style = CLASSIC): { from: string; to: string; line: string } | null {
  const better = betterMove(index, game);
  const san = better && engineChoice(game, index);
  if (!san) return null;
  return {
    ...better,
    line: fill(pick(style.better, index), {
      call: readAloud(moveFacts(positionBefore(game, index), san), style.words),
      Mover: side(game, index, style),
    }),
  };
}
