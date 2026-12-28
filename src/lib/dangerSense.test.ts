import { describe, expect, it } from 'vitest';
import { countPresses, explain, film, findDangers, pressedAt, scoreText, type Danger } from './dangerSense';
import { GAME_NAMES, loadGame } from './fixtures/load';
import { gradeMove, isWhiteToMove } from './grade';
import type { Side } from './pgn';

const CASES = GAME_NAMES.flatMap((name) => (['white', 'black'] as Side[]).map((side) => [name, side] as const));
const isMine = (name: string, index: number, side: Side) => {
  const game = loadGame(name);
  return isWhiteToMove(index ? game.moves[index - 1].fen : game.startFen) === (side === 'white');
};

describe.each(CASES)('%s as %s', (name, side) => {
  const game = loadGame(name);
  const dangers = findDangers(game, side);

  it('finds every costly mistake, and only on the player\'s turn', () => {
    const mistakes = game.moves.flatMap((move, i) => (isMine(name, i, side) && !move.isOnlyMove && gradeMove(i, game)!.lost >= 10 ? [i] : []));
    expect(dangers.filter(({ kind }) => kind === 'mistake').map(({ index }) => index)).toEqual(mistakes);
    for (const { index } of dangers) expect(isMine(name, index, side)).toBe(true);
    for (const danger of dangers) expect(explain(game, danger)).not.toMatch(/undefined|NaN/);
  });

  it('shows every danger, at a pace that gives nothing away', () => {
    const scenes = film(game, side, dangers);
    for (const { index } of dangers) expect(scenes.some((scene) => scene.index === index && scene.isMine)).toBe(true);
    expect(new Set(scenes.filter((scene) => scene.isMine).map(({ time }) => time)).size).toBe(1);
    expect(scenes.at(-1)!.index).toBe(game.moves.length - 1);
    expect(scenes.reduce((sum, { time }) => sum + time, 0)).toBeLessThan(151_000);
  });
});

it('sees the queen given away in the sample as Black, and the chance as White', () => {
  const game = loadGame('sample');
  const about = (side: Side) => findDangers(game, side).map(({ index, kind }) => `${kind} ${game.moves[index].san}`);
  expect(about('black')).toContain('mistake Ne7');
  expect(about('white')).toContain('chance d4'); // after 8...Ne7
});

it('counts a late press for the position before the reply', () => {
  const scenes = [{ index: 4, time: 1, isMine: false }, { index: 5, time: 1, isMine: true }, { index: 6, time: 1, isMine: false }, { index: 7, time: 1, isMine: true }];
  expect([0, 1, 2, 3].map((at) => pressedAt(scenes, at))).toEqual([undefined, 5, 5, 7]);
});

it('reports both numbers', () => {
  const dangers: Danger[] = [3, 5, 9].map((index) => ({ index, kind: 'mistake', lost: 20 }));
  expect(scoreText(countPresses(dangers, new Set([3, 9, 7])))).toBe('2 of 3 spotted, 1 false alarm');
  expect(scoreText(countPresses(dangers, new Set()))).toBe('0 of 3 spotted, no false alarms');
  expect(countPresses(dangers, new Set([11, 7])).falseAlarms).toEqual([7, 11]);
});
