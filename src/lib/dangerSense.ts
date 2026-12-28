// Danger Sense: an old game plays like a film, and the player presses a button when they feel something is there.
// This decides where something was there, and counts what was spotted.
import type { BeatGame } from './beats';
import { moveLabel } from './endCard';
import { gradeMove, isWhiteToMove } from './grade';
import type { Side } from './pgn';

export type DangerKind =
  | 'mistake' // the player went wrong here
  | 'chance' // the other side had just gone wrong
  | 'onlyMove'; // one good move, and the player found it

export interface Danger {
  index: number; // the half-move the player was about to play
  kind: DangerKind;
  lost: number; // points of winning chance that went, by whoever went wrong. 0 for onlyMove.
}

export interface Scene {
  index: number; // the half-move about to be played
  time: number; // milliseconds this position stays on the board
  isMine: boolean; // a press counts for a position with the player to move
}

export interface Score {
  spotted: Danger[];
  missed: Danger[];
  falseAlarms: number[]; // the half-moves they were pressed before
}

const COSTLY = 10; // points of winning chance, which is what a mistake costs

const MY_TIME = 2400;
const THEIR_TIME = 1000;
const LONGEST_FILM = 150_000;
const LEAD_IN = 6; // half-moves shown before the first danger, so it doesn't come at once

const fenBefore = (game: BeatGame, index: number) => (index === 0 ? game.startFen : game.moves[index - 1].fen);
const isMine = (game: BeatGame, index: number, side: Side) => isWhiteToMove(fenBefore(game, index)) === (side === 'white');

// Needs every score. A forced move is never one, because there was nothing to decide.
export function findDangers(game: BeatGame, side: Side): Danger[] {
  return game.moves.flatMap((move, index): Danger[] => {
    if (!isMine(game, index, side) || move.isOnlyMove) return [];
    const mine = gradeMove(index, game);
    if (mine && mine.lost >= COSTLY) return [{ index, kind: 'mistake', lost: mine.lost }];
    const theirs = index > 0 ? gradeMove(index - 1, game) : null;
    if (theirs && theirs.lost >= COSTLY) return [{ index, kind: 'chance', lost: theirs.lost }];
    // Taking back is the only move often enough, and everybody feels that one
    const takesBack = move.san.includes('x') && index > 0 && game.moves[index - 1].san.includes('x') && game.moves[index - 1].to === move.to;
    return mine?.quality === 'only_move' && !takesBack ? [{ index, kind: 'onlyMove', lost: 0 }] : [];
  });
}

// The film. It leaves out the known opening, and every position of the player's stays equally long, so the pace gives nothing away.
export function film(game: BeatGame, side: Side, dangers: Danger[]): Scene[] {
  const start = Math.max(0, Math.min(game.bookMoves ?? 0, (dangers[0]?.index ?? Infinity) - LEAD_IN, game.moves.length - 1));
  const scenes = game.moves.slice(start).map((_, i) => {
    const mine = isMine(game, start + i, side);
    return { index: start + i, time: mine ? MY_TIME : THEIR_TIME, isMine: mine };
  });
  const length = scenes.reduce((sum, { time }) => sum + time, 0);
  const pace = Math.min(1, LONGEST_FILM / length);
  return scenes.map((scene) => ({ ...scene, time: Math.round(scene.time * pace) }));
}

// Which position a press is about: the one on the board, or the last one of theirs if the reply is already being shown.
// Undefined before the player's first turn.
export const pressedAt = (scenes: Scene[], at: number) => scenes.slice(0, at + 1).findLast((scene) => scene.isMine)?.index;

export function countPresses(dangers: Danger[], presses: Set<number>): Score {
  return {
    spotted: dangers.filter(({ index }) => presses.has(index)),
    missed: dangers.filter(({ index }) => !presses.has(index)),
    falseAlarms: [...presses].filter((index) => !dangers.some((danger) => danger.index === index)).sort((a, b) => a - b),
  };
}

// "6 of 9 spotted, 3 false alarms"
export function scoreText({ spotted, missed, falseAlarms }: Score) {
  const alarms = falseAlarms.length;
  return `${spotted.length} of ${spotted.length + missed.length} spotted, ${alarms || 'no'} false alarm${alarms === 1 ? '' : 's'}`;
}

export function explain(game: BeatGame, { index, kind, lost }: Danger) {
  const move = moveLabel(fenBefore(game, index), game.moves[index].san);
  const points = `${Math.round(lost)} points of winning chance`;
  if (kind === 'mistake') return `You played ${move}. It cost ${points}.`;
  if (kind === 'onlyMove') return `Only one move was good, and you found it: ${move}.`;
  const theirs = moveLabel(fenBefore(game, index - 1), game.moves[index - 1].san);
  return `Your opponent had just played ${theirs}, which cost them ${points}. You answered ${move}.`;
}
