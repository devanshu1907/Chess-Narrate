import { describe, expect, it } from 'vitest';
import { Chess } from 'chess.js';
import { findBeats, MAX_BEATS, turningPoint, type BeatGame } from './beats';
import GAMES from './fixtures/game-scores.json'; // the sample and the six stories, scored by the site's engine at depth 14
import { gradeMove } from './grade';
import { playMove, type MoveItem } from './moves';

function load(name: string, clocks: (number | undefined)[] = []): BeatGame {
  const saved = GAMES.find((game) => game.name === name)!;
  const chess = new Chess();
  const startFen = chess.fen();
  const moves: MoveItem[] = saved.pgn.split(' ').map((san, i) => ({ ...playMove(chess, san), clock: clocks[i] }));
  const positions = [startFen, ...moves.map((move) => move.fen)];
  const byFen = <T,>(list: (T | null)[]) =>
    Object.fromEntries(list.flatMap((value, i) => (value === null ? [] : [[positions[i], value]]))) as Record<string, T>;
  return {
    moves, startFen, evalCache: byFen(saved.scores), bestMovesCache: byFen(saved.best), gapCache: byFen<number>(saved.gaps),
  };
}
const sans = (game: BeatGame) => findBeats(game).map(({ index }) => game.moves[index].san);
const beatFor = (game: BeatGame, san: string) => findBeats(game).find(({ index }) => game.moves[index].san === san);

describe.each(GAMES.map(({ name }) => name))('%s', (name) => {
  const game = load(name);

  it('has at most ten moments, in order, with the turning point among them', () => {
    const beats = findBeats(game);
    expect(beats.length).toBeGreaterThan(0);
    expect(beats.length).toBeLessThanOrEqual(MAX_BEATS);
    expect(beats.map(({ index }) => index)).toEqual(beats.map(({ index }) => index).sort((a, b) => a - b));
    const turning = beats.filter(({ reasons }) => reasons.includes('turning_point'));
    expect(turning.map(({ index }) => index)).toEqual([turningPoint(game)!.index]);
  });

  it('has the error that cost the most as its turning point', () => {
    const costs = game.moves.map((_, i) => gradeMove(i, game)!).filter(({ quality }) =>
      ['dubious', 'mistake', 'blunder'].includes(quality)).map(({ lost }) => lost);
    expect(turningPoint(game)!.lost).toBe(Math.max(...costs));
  });
});

it('picks the moves these games are famous for', () => {
  expect(sans(load('sample'))).toEqual(expect.arrayContaining(['Nxf7', 'Ne7']));
  expect(sans(load('opera-game'))).toEqual(expect.arrayContaining(['Nxb5', 'Rxd7', 'Qb8+', 'Rd8#']));
  expect(sans(load('game-of-the-century'))).toEqual(expect.arrayContaining(['Na4', 'Be6', 'Rc2#']));
  expect(sans(load('evergreen-game'))).toEqual(expect.arrayContaining(['Qxd7+', 'Bxe7#']));
});

it('says why', () => {
  expect(beatFor(load('opera-game'), 'Qb8+')!.reasons).toEqual(['sacrifice', 'only_move']);
  expect(beatFor(load('opera-game'), 'Rd8#')!.reasons).toContain('checkmate');
});

it('skips a routine recapture and pieces left hanging in a lost position', () => {
  expect(beatFor(load('sample'), 'Kxf7')).toBeUndefined(); // the only good move, but anyone takes back
  expect(beatFor(load('game-of-the-century'), 'Kg1')).toBeUndefined();
});

it('keeps the turning point even when ten other moments score higher', () => {
  // One small error in a game where ten other moves are the only good ones
  const chess = new Chess();
  const startFen = chess.fen();
  const line = 'Nf3 Nf6 Ng1 Ng8 Nc3 Nc6 Nb1 Nb8 e4 e5 a3 a6'.split(' ');
  const moves = line.map((san) => playMove(chess, san));
  const before = (i: number) => (i === 0 ? startFen : moves[i - 1].fen);
  const evalCache = Object.fromEntries([startFen, ...moves.map(({ fen }) => fen)].map((fen) => [fen, 0]));
  evalCache[moves[10].fen] = -60; // a3 costs about 5.5 points
  evalCache[moves[11].fen] = -60;
  const others = moves.map((_, i) => i).filter((i) => i !== 10);
  const game: BeatGame = {
    moves, startFen, evalCache,
    bestMovesCache: Object.fromEntries(others.map((i) => [before(i), moves[i].from + moves[i].to])),
    gapCache: Object.fromEntries(others.map((i) => [before(i), 40])),
  };
  const beats = findBeats(game);
  expect(beats).toHaveLength(MAX_BEATS);
  expect(beats.find(({ index }) => index === 10)!.reasons).toEqual(['turning_point']);
  expect(beats.filter(({ score }) => score > beats.find(({ index }) => index === 10)!.score)).toHaveLength(9);
});

describe('time trouble', () => {
  const low = (seconds: number) => load('opera-game').moves.map(() => seconds);

  it('makes a moment bigger', () => {
    const calm = beatFor(load('opera-game'), 'Qb8+')!;
    const rushed = beatFor({ ...load('opera-game', low(5)), startClock: 300 }, 'Qb8+')!;
    expect(rushed.reasons).toContain('time_trouble');
    expect(rushed.score).toBeGreaterThan(calm.score);
  });

  it('is not a moment by itself', () => {
    const beats = findBeats({ ...load('opera-game', low(5)), startClock: 300 });
    expect(beats.every(({ reasons }) => reasons.some((reason) => reason !== 'time_trouble') || reasons.length === 1)).toBe(true);
    expect(beatFor({ ...load('opera-game', low(5)), startClock: 300 }, 'e4')).toBeUndefined();
  });

  it('depends on how long the game is', () => {
    const at = (clock: number, startClock?: number) =>
      beatFor({ ...load('opera-game', low(clock)), startClock }, 'Qb8+')!.reasons.includes('time_trouble');
    expect(at(20, 600)).toBe(true);
    expect(at(20, 60)).toBe(false); // a third of a bullet game is still left
    expect(at(40, 3600)).toBe(false);
    expect(at(20)).toBe(false); // the clock started at 20 as far as we know
  });
});

it('leaves out what the engine has not scored yet', () => {
  const game = load('opera-game');
  expect(findBeats({ ...game, evalCache: {} })).toEqual([]);
  expect(turningPoint({ ...game, evalCache: {} })).toBeNull();
});
