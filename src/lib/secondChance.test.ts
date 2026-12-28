import { expect, it } from 'vitest';
import { GAME_NAMES, loadGame } from './fixtures/load';
import { gradeMove, isWhiteToMove } from './grade';
import type { GameDetails } from './pgn';
import { maiaFor, whereItWentWrong, whoTriesAgain } from './secondChance';

it('finds the Maia closest to a rating', () => {
  expect([undefined, '', '?', 400, '1149', 1150, '1520', 2700].map(maiaFor)).toEqual([1500, 1500, 1500, 1100, 1100, 1200, 1500, 1900]);
});

it('is for whoever did not win', () => {
  const details = (result?: GameDetails['result']): GameDetails => ({ white: { name: 'a' }, black: { name: 'b' }, result });
  expect(whoTriesAgain('white', details('1-0'))).toBeNull();
  expect(whoTriesAgain('white', details('0-1'))).toBe('white');
  expect(whoTriesAgain('black', details('1/2-1/2'))).toBe('black');
  expect(whoTriesAgain(null, details('0-1'))).toBe('white');
  expect(whoTriesAgain(null, details())).toBeNull();
  expect(whoTriesAgain('black', null)).toBe('black');
});

it('goes back to their own costliest move in every game', () => {
  for (const name of GAME_NAMES) {
    const game = loadGame(name);
    for (const side of ['white', 'black'] as const) {
      const index = whereItWentWrong(game, side)!;
      const isTheirs = (i: number) => isWhiteToMove(i ? game.moves[i - 1].fen : game.startFen) === (side === 'white');
      expect(isTheirs(index)).toBe(true);
      const losses = game.moves.map((move, i) => (isTheirs(i) && !move.isOnlyMove ? gradeMove(i, game)!.lost : 0));
      expect(gradeMove(index, game)!.lost).toBe(Math.max(...losses));
    }
  }
});

it('falls back to their last move if nothing cost anything', () => {
  const game = loadGame('sample');
  const flat = { ...game, evalCache: Object.fromEntries(Object.keys(game.evalCache).map((fen) => [fen, 0])) };
  const index = whereItWentWrong(flat, 'white')!;
  expect(index).toBeGreaterThanOrEqual(game.moves.length - 3);
});
