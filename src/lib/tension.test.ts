import { expect, it } from 'vitest';
import { turningPoint } from './beats';
import { GAME_NAMES, loadGame } from './fixtures/load';
import { beatsPerMinute, loudness, tensions } from './tension';

it.each(GAME_NAMES)('%s: stays between 0 and 1, and is high at the turning point', (name) => {
  const game = loadGame(name);
  const all = tensions(game);
  expect(all).toHaveLength(game.moves.length);
  expect(Math.min(...all)).toBeGreaterThanOrEqual(0);
  expect(Math.max(...all)).toBeLessThanOrEqual(1);
  expect(all[turningPoint(game)!.index]).toBeGreaterThan(0.3);
});

it('builds up to a swing, then dies away', () => {
  const game = loadGame('game-of-the-century');
  const evalCache = Object.fromEntries(Object.keys(game.evalCache).map((fen) => [fen, 0]));
  game.moves.slice(20).forEach(({ fen }) => { evalCache[fen] = 300; });
  const all = tensions({ ...game, evalCache });
  expect(all[14]).toBeLessThan(all[17]);
  expect(all[17]).toBeLessThan(all[20]);
  expect(all[24]).toBeLessThan(all[20]);
  expect(loudness(all[0])).toBe(0);
});

it('is silent in a calm game, and faster and louder in a sharp one', () => {
  expect(loudness(0)).toBe(0);
  expect(loudness(1)).toBeGreaterThan(loudness(0.3));
  expect(beatsPerMinute(1)).toBeGreaterThan(beatsPerMinute(0.3));
});
