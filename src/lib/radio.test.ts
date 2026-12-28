import { describe, expect, it } from 'vitest';
import { Chess } from 'chess.js';
import type { BeatGame } from './beats';
import { commentate } from './commentary';
import { GAME_NAMES, loadGame } from './fixtures/load';
import { playMove } from './moves';
import { radioScript } from './radio';
import { isOurLine } from './spokenLines';

const scriptOf = (game: BeatGame, side: 'white' | 'black' | null = null, result?: '1-0' | '0-1' | '1/2-1/2') =>
  radioScript(game, commentate(game, side), { white: { name: 'Ann' }, black: { name: 'Bo' }, result });
const texts = (...args: Parameters<typeof scriptOf>) => scriptOf(...args).map(({ text }) => text);

describe.each(GAME_NAMES)('%s', (name) => {
  const game = loadGame(name);

  it('only says lines the server knows, and no names', () => {
    for (const side of [null, 'white', 'black'] as const) {
      const script = texts(game, side, '1-0');
      expect(script.filter((line) => !isOurLine(line))).toEqual([]);
      expect(script.join(' ')).not.toMatch(/undefined|\{|Ann|Bo\b/);
    }
  });

  it('says who is ahead after every moment but the last', () => {
    const script = texts(game);
    const verdicts = script.filter((line) => /^(White|Black) is (winning|clearly better|a little better)\.$|about even/.test(line));
    expect(verdicts.length).toBeGreaterThanOrEqual(script.filter((line) => /^Move \d+\./.test(line)).length - 1);
    expect(script.some((line) => line.includes('The king is on'))).toBe(true);
  });

  it('lasts a few minutes', () => {
    const seconds = scriptOf(game).reduce((sum, { text, pause }) => sum + text.length / 16 + pause / 1000, 0);
    expect(seconds).toBeGreaterThan(60);
    expect(seconds).toBeLessThan(360);
  });
});

it('gives the right side the credit, with the right reason', () => {
  const chess = new Chess();
  // White wins a queen for a knight's pawn
  const moves = ['e4', 'e5', 'Nf3', 'Qg5', 'Nxg5'].map((san) => playMove(chess, san));
  const scores = [30, 30, 40, 900, 950];
  const evalCache = Object.fromEntries([[new Chess().fen(), 30], ...moves.map(({ fen }, i) => [fen, scores[i]])]);
  const script = texts({ startFen: new Chess().fen(), moves, evalCache, bestMovesCache: {} }, null, '1-0');
  expect(script).toContain('White is winning.');
  expect(script).toContain('Material is level, so it comes down to where the pieces stand.');
  expect(script).toContain('White has a queen, two rooks, two bishops, two knights and eight pawns. The king is on e1.');
  expect(script).toContain('The game stops here, and White wins.');
  expect(script).toContain('The turning point was move 2 by Black. Queen to g5.');
});

it('gives a reason once, for as long as it holds', () => {
  const script = texts(loadGame('opera-game'));
  expect(script.filter((line) => line.includes('still in the middle, on e8'))).toHaveLength(1);
  expect(texts(loadGame('sample'))).toContain("Black's king is out in the open, on e6.");
});

it('ends every kind of game', () => {
  const game = loadGame('opera-game');
  expect(texts(game)).toContain('That is checkmate, so White wins the game.');
  const cut = { ...game, moves: game.moves.slice(0, 20) };
  expect(texts(cut)).toContain('That is where the game stops.');
  expect(texts(cut, null, '0-1')).toContain('The game stops here, and Black wins.');
  expect(texts(cut, null, '1/2-1/2')).toContain('The game ends in a draw.');
});

it('refuses a radio line with something else in it', () => {
  expect(isOurLine('White has a queen and two rooks. The king is on g1.')).toBe(true);
  expect(isOurLine('White has a big sale on now. The king is on g1.')).toBe(false);
});
