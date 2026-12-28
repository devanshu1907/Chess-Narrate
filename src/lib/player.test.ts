import { afterEach, expect, it, vi } from 'vitest';
import type { ImportedGame } from './import';
import { forgetPlayer, loadPlayer, newGamesText, savePlayer, sinceWhen } from './player';

const at = (day: number, hour = 12) => new Date(2026, 11, day, hour).getTime(); // December 2026
const game = (endedAt: number): ImportedGame =>
  ({ id: String(endedAt), player: 'lichess:anna', pgn: '', userColor: 'white', opponent: 'Ben', outcome: 'Won', speed: 'blitz', endedAt });

const useStorage = (start: Record<string, string> = {}) => {
  const items = new Map(Object.entries(start));
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => items.get(key) ?? null,
    setItem: (key: string, value: string) => items.set(key, value),
    removeItem: (key: string) => items.delete(key),
  });
};
afterEach(() => vi.unstubAllGlobals());

it('remembers a player, and forgets them', () => {
  useStorage();
  expect(loadPlayer()).toBeNull();
  savePlayer('lichess', 'Anna', [game(5), game(9), game(2)]);
  expect(loadPlayer()).toMatchObject({ site: 'lichess', name: 'Anna', newest: 9 });
  forgetPlayer();
  expect(loadPlayer()).toBeNull();
});

it.each(['{', '7', '{"site":"toString","name":"a","newest":1,"seenAt":1}', '{"site":"lichess"}'])('ignores bad data: %s', (saved) => {
  useStorage({ 'chess-player': saved });
  expect(loadPlayer()).toBeNull();
});

it('copes with blocked storage', () => {
  vi.stubGlobal('localStorage', { getItem() { throw new Error('blocked'); }, setItem() { throw new Error('blocked'); } });
  expect(loadPlayer()).toBeNull();
  expect(() => savePlayer('lichess', 'Anna', [])).not.toThrow();
});

it('says when, counting days by the calendar', () => {
  const now = at(28, 1); // a Monday, one in the morning
  expect([at(28, 0), at(27, 23), at(22), at(21)].map((time) => sinceWhen(time, now)))
    .toEqual(['earlier today', 'yesterday', 'Tuesday', '21 December']);
});

it('counts only games that ended after the newest one seen', () => {
  const player = { site: 'lichess' as const, name: 'Anna', newest: at(22), seenAt: at(22, 14) };
  const text = (days: number[]) => newGamesText(player, days.map((day) => game(at(day))), at(28));
  expect(text([26, 25, 24, 22, 21])).toBe('3 new games since Tuesday.');
  expect(text([26, 22])).toBe('1 new game since Tuesday.');
  expect(text([22, 21])).toBe('No new games since Tuesday.');
  expect(text([27, 26, 25])).toBe('3 new games since Tuesday.');
  expect(text(Array(20).fill(27))).toBe('20+ new games since Tuesday.');
});
