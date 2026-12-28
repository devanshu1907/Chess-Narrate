import { describe, expect, it } from 'vitest';
import { Chess } from 'chess.js';
import { BETTER, YOUR_MOVE } from '../data/lines';
import { isOurLine } from './spokenLines';
import { findBeats, turningPoint, type BeatGame } from './beats';
import { GAME_NAMES, loadGame } from './fixtures/load';
import { askLine, betterAnswer, findStops, isEngineChoice, isRight, judgeAttempt, verdictLine } from './yourMove';

const stopsOf = (game: BeatGame) => findStops(findBeats(game), game);

it.each(GAME_NAMES)('%s stops once or twice, and at the turning point if there was a better move', (name) => {
  const game = loadGame(name);
  const stops = stopsOf(game);
  expect(stops.length).toBeGreaterThanOrEqual(1);
  expect(stops.length).toBeLessThanOrEqual(2);
  const { index } = turningPoint(game)!;
  expect(stops.includes(index)).toBe(!isEngineChoice(game, index, game.moves[index]));
  if (stops.length === 2) expect(stops[1] - stops[0]).toBeGreaterThanOrEqual(4);
});

it('never asks for a move when only one is legal', () => {
  const game = loadGame('opera-game');
  const moves = game.moves.map((move) => ({ ...move, isOnlyMove: true }));
  expect(findStops(findBeats(game), { ...game, moves })).toEqual([]);
});

describe('judging a move', () => {
  const game = loadGame('opera-game');
  const index = game.moves.findIndex(({ san }) => san === 'Qb8+');
  const fen = game.moves[index - 1].fen;
  const attempt = (san: string, at = fen) => {
    const { from, to, after } = new Chess(at).move(san);
    return { san, from, to, fen: after };
  };

  it("counts the game's own good move", () => {
    expect(judgeAttempt(game, index, attempt('Qb8+'), 9900).verdict).toBe('asPlayed');
  });

  it('counts a different move that is as good', () => {
    const { verdict } = judgeAttempt(game, index, attempt('Qb7'), 2000);
    expect(verdict).toBe('good');
    expect(isRight(verdict)).toBe(true);
  });

  it('does not count one that throws the win away', () => {
    const { verdict } = judgeAttempt(game, index, attempt('Qb7'), 0);
    expect(verdict).toBe('missed');
    expect(isRight(verdict)).toBe(false);
  });

  it("knows the game's error, and the better move, with Black to play", () => {
    const game = loadGame('sample');
    const at = turningPoint(game)!.index; // 8...Ne7
    const before = game.moves[at - 1].fen;
    const same = attempt(game.moves[at].san, before);
    expect(judgeAttempt(game, at, same, game.evalCache[game.moves[at].fen]).verdict).toBe('sameMistake');
    const best = game.bestMovesCache[before];
    const better = new Chess(before).move({ from: best.slice(0, 2), to: best.slice(2, 4) });
    expect(judgeAttempt(game, at, { ...better, fen: better.after }, game.evalCache[before]).verdict).toBe('best');
  });

  it('fills every line', () => {
    expect(askLine(game, index)).toContain('White');
    for (const verdict of Object.keys(YOUR_MOVE.verdicts) as (keyof typeof YOUR_MOVE.verdicts)[]) {
      for (const i of [index, index + 1]) {
        const move = attempt(i === index ? 'Qb7' : game.moves[i].san, i === index ? fen : game.moves[index].fen);
        expect(verdictLine(game, i, move, { verdict, chance: 60 })).toMatch(/^[^{}]+$/);
      }
    }
  });
});

describe('the better move', () => {
  it.each(GAME_NAMES)('%s: is named at the turning point if there is a stop, and is the one on the arrow', (name) => {
    const game = loadGame(name);
    const { index } = turningPoint(game)!;
    if (!stopsOf(game).includes(index)) return;
    const { from, to, line } = betterAnswer(game, index)!;
    const before = index ? game.moves[index - 1].fen : game.startFen;
    expect(game.bestMovesCache[before].slice(0, 4)).toBe(from + to);
    expect(line).toContain(to); // none of these is castling
    expect(isOurLine(line)).toBe(true);
  });

  it('is Knight to b4 in the sample', () => {
    const game = loadGame('sample');
    expect(betterAnswer(game, turningPoint(game)!.index)).toMatchObject({ from: 'c6', to: 'b4', line: expect.stringContaining('Knight to b4') });
  });

  it('is left out where the player found it', () => {
    const game = loadGame('opera-game');
    expect(betterAnswer(game, game.moves.findIndex(({ san }) => san === 'Qb8+'))).toBeNull();
  });

  it('starts a sentence with the move', () => {
    for (const line of BETTER) expect(line).toMatch(/(^|\. )\{call\}\./);
  });
});
