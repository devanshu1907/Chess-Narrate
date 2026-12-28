import { expect, it } from 'vitest';
import { DEEP_DEPTH, QUICK_DEPTH, nextSearch, progressOf, uncompared, unrefined } from './passes';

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

it('reports progress that only goes up, even when the engine changes its mind', () => {
  const moves = [
    { from: 'e2', to: 'e4', fen: 'a' },
    { from: 'e7', to: 'e5', fen: 'b' },
    { from: 'g1', to: 'f3', fen: 'c' },
  ];
  const positions = ['start', 'a', 'b', 'c'];
  // The quick look likes one played move, and the deeper pass likes three
  const quickBest: Record<string, string> = { start: 'e2e4', a: 'c7c5', b: 'f2f4', c: 'b8c6' };
  const deepBest: Record<string, string> = { start: 'e2e4', a: 'e7e5', b: 'g1f3', c: 'b8c6' };
  const caches = {
    evalCache: {} as Record<string, number>, depthCache: {} as Record<string, number>,
    bestMovesCache: {} as Record<string, string>, gapCache: {} as Record<string, number>,
  };
  const seen = [progressOf('start', moves, caches)];
  for (;;) {
    const search = nextSearch(
      positions.filter((fen) => caches.evalCache[fen] === undefined),
      unrefined(positions, caches.evalCache, caches.depthCache),
      uncompared('start', moves, caches.bestMovesCache, caches.gapCache),
    );
    if (!search) break;
    if (search.lines === 2) caches.gapCache[search.fen] = 3;
    else {
      caches.evalCache[search.fen] = 10;
      caches.depthCache[search.fen] = search.depth;
      caches.bestMovesCache[search.fen] = (search.depth === DEEP_DEPTH ? deepBest : quickBest)[search.fen];
    }
    seen.push(progressOf('start', moves, caches));
  }
  expect(seen).toHaveLength(12); // 4 quick, 4 deep and 3 compared
  expect(seen[0]).toBe(0);
  expect(seen.at(-1)).toBeCloseTo(1);
  seen.slice(1).forEach((now, i) => expect(now).toBeGreaterThan(seen[i]));
});
