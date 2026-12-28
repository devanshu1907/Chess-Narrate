import { describe, expect, it } from 'vitest';
import type { Summary } from './memory';
import { season, SEASON_LENGTH } from './season';

let next = 0;
const game = (rest: Partial<Summary> = {}): Summary => ({
  id: `g${++next}`, player: 'lichess:anna', side: 'white', outcome: 'Draw', endedAt: next, opponent: 'Ben',
  lowest: 40, highest: 60, link: '/g/?m=a', hanging: [], shortOfTime: false, ...rest,
});
const quiet = (count: number) => Array.from({ length: count }, () => game());
const chapter = (games: Summary[], title: string) => season(games)!.chapters.find((found) => found.title === title);

it('needs a few games, and then takes the latest twenty', () => {
  expect(season(quiet(2))).toBeNull();
  const games = quiet(25);
  const story = season([...games].reverse())!;
  expect(story.games).toEqual(games.slice(-SEASON_LENGTH));
  expect(story).toMatchObject({ won: 0, drawn: 20, lost: 0, chapters: [] });
});

describe('a chapter comes with its proof', () => {
  it('best win: the highest rating that was beaten', () => {
    const win = game({ outcome: 'Won', opponentRating: 1900, opponent: 'Cy' });
    const games = [game({ outcome: 'Won', opponentRating: 1500 }), win, game({ outcome: 'Lost', opponentRating: 2400 })];
    expect(chapter(games, 'The best win')).toMatchObject({ games: [win], text: expect.stringContaining('Cy (1900)') });
    expect(chapter([game({ outcome: 'Won' }), ...quiet(2)], 'The best win')).toBeUndefined(); // nobody has a rating
  });

  it('comeback and the one that got away', () => {
    const back = game({ outcome: 'Won', lowest: 4 });
    const away = game({ outcome: 'Lost', highest: 97 });
    const games = [back, game({ outcome: 'Won', lowest: 20 }), away, game({ outcome: 'Lost', lowest: 1 })];
    expect(chapter(games, 'The comeback')).toMatchObject({ games: [back], text: expect.stringContaining('4%') });
    expect(chapter(games, 'The one that got away')).toMatchObject({ games: [away], text: expect.stringContaining('97%') });
  });

  it('streak: only wins in a row', () => {
    const wins = [1, 2, 3].map(() => game({ outcome: 'Won' }));
    expect(chapter([...quiet(1), ...wins, ...quiet(1)], 'The streak')).toMatchObject({ games: wins, text: expect.stringMatching(/^Three wins/) });
    expect(chapter([wins[0], wins[1], { ...game(), endedAt: wins[1].endedAt + 0.5 }, wins[2]], 'The streak')).toBeUndefined();
  });

  it('openings: one colour at a time, and only if most games went that way', () => {
    const opening = 'Sicilian Defense';
    const lost = [1, 2].map(() => game({ opening, side: 'black', outcome: 'Lost' }));
    const won = [1, 2].map(() => game({ opening, outcome: 'Won' }));
    const games = [...lost, ...won, game({ opening, side: 'black' })];
    expect(chapter(games, 'The opening that keeps beating you'))
      .toMatchObject({ games: lost, text: 'Sicilian Defense with black: three games, two losses.' });
    expect(chapter(games, 'The opening on your side')).toMatchObject({ games: won, text: 'Sicilian Defense with white: two games, two wins.' });
    const even = [...lost, game({ opening, side: 'black' }), game({ opening, side: 'black', outcome: 'Won' })];
    expect(chapter(even, 'The opening that keeps beating you')).toBeUndefined();
  });

  it('habit and clock: counted per game', () => {
    const twice = game({ hanging: [{ piece: 'n', square: 'f6' }, { piece: 'n', square: 'c6' }], shortOfTime: true });
    const once = game({ hanging: [{ piece: 'n', square: 'a5' }], shortOfTime: true });
    expect(chapter([twice, ...quiet(2)], 'The habit to break')).toBeUndefined();
    expect(chapter([twice, once, ...quiet(1)], 'The habit to break')).toMatchObject({ games: [twice, once], text: expect.stringMatching(/two games.*knight/) });
    expect(chapter([twice, once, ...quiet(1)], 'The clock')).toMatchObject({ games: [twice, once] });
  });
});
