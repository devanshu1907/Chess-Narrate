// Plans the 20-second clip of a game's key moment: what is on screen at every point in time.
// Drawing and recording it is in clipVideo.ts, which only works in a browser.
import type { BeatGame } from './beats';
import type { Commentary } from './commentary';
import { endCard } from './endCard';
import { moveFacts } from './facts';
import { betterMove, isWhiteToMove } from './grade';
import { sideName, type GameDetails, type Side } from './pgn';
import { CLASSIC, type Style } from './style';
import { fill, readAloud, sideWord } from './words';
import { findStops } from './yourMove';

export const CLIP_LENGTH = 20_000;

// In milliseconds from the start
export const QUESTION = 5200; // the board stops, and the viewer has until ANSWER
export const ANSWER = 10_400;
const ANALYST = 12_800;
export const ENDING = 17_600;
const FIRST_MOVE = 1400;
const MOVE_GAP = 950;
const LEAD_IN = 4; // half-moves before the key one

export interface ClipMove {
  at: number;
  index: number; // which half-move of the game
}

export interface Clip {
  title: string;
  orientation: Side;
  startIndex: number; // the last move already on the board when it opens. -1 is the starting position.
  moves: ClipMove[]; // the last one is the key move
  hook: string;
  question: string[];
  caller: string;
  analyst: string;
  better: { from: string; to: string } | null; // an arrow, once the analyst speaks
  ending: string[];
}

// The turning point, if the viewer could have done better there. Otherwise the last good move worth finding.
function keyMoment(game: BeatGame, commentary: Commentary[]) {
  const stops = findStops(commentary, game);
  const turning = commentary.find(({ reasons }) => reasons.includes('turning_point'))?.index;
  const canGuess = stops.length > 0;
  const index = turning !== undefined && stops.includes(turning) ? turning : stops.at(-1) ?? commentary.at(-1)?.index ?? game.moves.length - 1;
  return { index, canGuess };
}

export function planClip(
  game: BeatGame,
  commentary: Commentary[],
  details: GameDetails | null,
  orientation: Side,
  style: Style = CLASSIC,
): Clip {
  const { clip, words } = style;
  const { index, canGuess } = keyMoment(game, commentary);
  const fenBefore = index ? game.moves[index - 1].fen : game.startFen;
  const moment = commentary.find((beat) => beat.index === index);
  const lead = Math.min(LEAD_IN, index);
  const toMove = fill(clip.toMove, { Side: sideWord(isWhiteToMove(fenBefore) ? 'w' : 'b', words) });

  return {
    title: `${sideName('white', details)} v ${sideName('black', details)}`,
    orientation,
    startIndex: index - lead - 1,
    moves: [
      ...Array.from({ length: lead }, (_, i) => ({ at: FIRST_MOVE + i * MOVE_GAP, index: index - lead + i })),
      { at: ANSWER, index },
    ],
    hook: canGuess ? clip.find : clip.watch,
    question: canGuess ? [toMove, clip.question] : [toMove],
    caller: moment?.caller ?? `${readAloud(moveFacts(fenBefore, game.moves[index].san), words)}.`,
    analyst: moment?.analyst ?? '',
    better: betterMove(index, game),
    ending: [endCard(game, commentary, details, style).headline ?? clip.next, clip.replay],
  };
}

export type Caption =
  | { kind: 'hook' | 'question' | 'ending'; lines: string[] }
  | { kind: 'comment'; caller: string; analyst: string };

export function captionAt(clip: Clip, time: number): Caption {
  if (time < QUESTION) return { kind: 'hook', lines: [clip.hook] };
  if (time < ANSWER) return { kind: 'question', lines: clip.question };
  if (time < ENDING) return { kind: 'comment', caller: clip.caller, analyst: time < ANALYST ? '' : clip.analyst };
  return { kind: 'ending', lines: clip.ending };
}

export const showsArrow = (time: number) => time >= ANALYST && time < ENDING;
