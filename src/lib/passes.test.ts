import { expect, it } from 'vitest';
import { DEEP_DEPTH, QUICK_DEPTH, nextSearch, uncompared, unrefined } from './passes';

const game = ['start', 'a', 'b'];
const scores = { start: 30, a: 20, b: 10 };

it('finishes each pass before starting the next', () => {
  expect(nextSearch(['b'], ['start'], ['a'])).toEqual({ fen: 'b', depth: QUICK_DEPTH, lines: 1 });
  expect(nextSearch([], ['start'], ['a'])).toEqual({ fen: 'start', depth: DEEP_DEPTH, lines: 1 });
  expect(nextSearch([], [], ['a'])).toEqual({ fen: 'a', depth: QUICK_DEPTH, lines: 2 });
  expect(nextSearch([], [], [])).toBeNull();
});

it('goes deeper in game order, once per position, and only after its quick look', () => {
  expect(unrefined(game, scores, {})).toEqual(game);
  expect(unrefined(game, scores, { start: DEEP_DEPTH, a: QUICK_DEPTH })).toEqual(['a', 'b']);
  expect(unrefined(['a', 'b', 'a'], scores, {})).toEqual(['a', 'b']);
  expect(unrefined(game, {}, {})).toEqual([]);
});

it("compares moves only where the player found the engine's best one", () => {
  const moves = [
    { from: 'e2', to: 'e4', fen: 'a' },
    { from: 'e7', to: 'e5', fen: 'b' },
    { from: 'g1', to: 'f3', fen: 'c', isOnlyMove: true },
  ];
  const best = { start: 'e2e4', a: 'c7c5', b: 'g1f3' };
  expect(uncompared('start', moves, best, {})).toEqual(['start']);
  expect(uncompared('start', moves, best, { start: 3 })).toEqual([]);
});
