import { expect, it } from 'vitest';
import { DEEP_DEPTH, QUICK_DEPTH, nextSearch, unrefined } from './passes';

const game = ['start', 'a', 'b'];
const scores = { start: 30, a: 20, b: 10 };
const quick = { start: QUICK_DEPTH, a: QUICK_DEPTH, b: QUICK_DEPTH };

it('finishes the quick pass before going deeper', () => {
  expect(nextSearch(['b'], game, { start: 30, a: 20 }, quick)).toEqual({ fen: 'b', depth: QUICK_DEPTH });
});

it('then goes through the game again in the same order', () => {
  expect(nextSearch([], game, scores, quick)).toEqual({ fen: 'start', depth: DEEP_DEPTH });
  expect(nextSearch([], game, scores, { ...quick, start: DEEP_DEPTH })).toEqual({ fen: 'a', depth: DEEP_DEPTH });
});

it('stops when every position has a deep score', () => {
  const deep = { start: DEEP_DEPTH, a: DEEP_DEPTH, b: DEEP_DEPTH };
  expect(nextSearch([], game, scores, deep)).toBeNull();
});

it('does not go deeper on a position without a quick score, and counts a repeated one once', () => {
  expect(nextSearch([], game, {}, {})).toBeNull();
  expect(unrefined(['a', 'b', 'a'], scores, quick)).toEqual(['a', 'b']);
});
