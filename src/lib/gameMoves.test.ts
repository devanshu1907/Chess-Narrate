import { expect, it } from 'vitest';
import { GAME_NAMES, loadGame } from './fixtures/load';
import { countQualities, isWhiteMoveIn, labelIn, moveNumberIn } from './gameMoves';
import { readPgn } from './pgn';

it('numbers the moves of a normal game', () => {
  const game = loadGame('opera-game');
  expect([0, 1, 2, 30].map((index) => labelIn(game, index))).toEqual(['1.e4', '1...e5', '2.Nf3', '16.Qb8+']);
});

it('reads the side and the number from a set position with Black to move', () => {
  const game = readPgn('[SetUp "1"]\n[FEN "4k3/8/8/8/8/8/4p3/K7 b - - 0 40"]\n\n40... e1=N 41. Kb2 *');
  expect(isWhiteMoveIn(game, 0)).toBe(false);
  expect(moveNumberIn(game, 1)).toBe(41);
  expect([0, 1].map((index) => labelIn(game, index))).toEqual(['40...e1=N', '41.Kb2']);
});

it('counts every move once, on the side that played it', () => {
  for (const name of GAME_NAMES) {
    const game = loadGame(name);
    const { whiteStats, blackStats } = countQualities(game);
    const sum = (stats: object) => Object.values(stats).reduce((total, count) => total + count, 0);
    expect(sum(whiteStats)).toBe(Math.ceil(game.moves.length / 2));
    expect(sum(blackStats)).toBe(Math.floor(game.moves.length / 2));
  }
});
