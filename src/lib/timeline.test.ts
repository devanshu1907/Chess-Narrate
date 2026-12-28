import { describe, expect, it } from 'vitest';
import { commentate } from './commentary';
import { GAME_NAMES, loadGame } from './fixtures/load';
import { buildTimeline, timelineLength } from './timeline';

const lengthOf = (name: string) => {
  const game = loadGame(name);
  return { halfMoves: game.moves.length, minutes: timelineLength(buildTimeline(game, commentate(game))) / 60_000 };
};

it.each(['game-of-the-century', 'kasparovs-immortal'])('%s, about 40 moves, lasts two to three minutes', (name) => {
  const { halfMoves, minutes } = lengthOf(name);
  expect(halfMoves).toBeGreaterThanOrEqual(80);
  expect(minutes).toBeGreaterThan(2);
  expect(minutes).toBeLessThan(3);
});

it('does so with few big moments or none, too', () => {
  const game = loadGame('game-of-the-century');
  for (const count of [0, 3]) {
    const minutes = timelineLength(buildTimeline(game, commentate(game).slice(0, count))) / 60_000;
    expect(minutes).toBeGreaterThanOrEqual(1.95);
    expect(minutes).toBeLessThan(3);
  }
});

it('never rushes the quiet moves of a short game', () => {
  for (const name of ['sample', 'opera-game']) {
    const game = loadGame(name);
    for (const { before } of buildTimeline(game, commentate(game))) expect(before).toBeGreaterThanOrEqual(700);
  }
});

describe.each(GAME_NAMES)('%s', (name) => {
  const game = loadGame(name);
  const steps = buildTimeline(game, commentate(game));

  it('has a step for every move, and words for every big one', () => {
    expect(steps).toHaveLength(game.moves.length);
    expect(steps.flatMap(({ moment }, i) => (moment ? [i] : []))).toEqual(commentate(game).map(({ index }) => index));
  });

  it('waits longer before a bigger moment', () => {
    const moments = steps.filter(({ moment }) => moment).sort((a, b) => a.moment!.score - b.moment!.score);
    expect(moments.map(({ before }) => before)).toEqual(moments.map(({ before }) => before).sort((a, b) => a - b));
  });
});
