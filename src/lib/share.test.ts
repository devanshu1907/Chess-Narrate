import { expect, it } from 'vitest';
import { Chess } from 'chess.js';
import { greetingFen, packGame, shareLink, unpackGame } from './share';
import { readPgn, type GameDetails } from './pgn';

const START = new Chess().fen();
const details: GameDetails = {
  white: { name: 'Vladislav_Voitovich', rating: '2828' },
  black: { name: 'BornForTheEndgame', rating: '2873' },
  result: '1/2-1/2',
};

// A long legal game with every kind of move in it. The same one each time.
function longGame(moveCount: number) {
  const chess = new Chess();
  const moves: { san: string; from: string; to: string; fen: string }[] = [];
  let seed = 7;
  while (moves.length < moveCount && !chess.isGameOver()) {
    const legal = chess.moves();
    seed = (seed * 48271) % 2147483647;
    const { san, from, to, after } = chess.move(legal[seed % legal.length]);
    moves.push({ san, from, to, fen: after });
  }
  return { moves, end: chess.fen() };
}

it('fits 60 moves each, with names and ratings, in 300 characters', () => {
  const { moves, end } = longGame(120);
  expect(moves).toHaveLength(120);
  const link = shareLink('https://chessnarrate.com', { startFen: START, moves }, details, 'black', 60);
  expect(link.length).toBeLessThan(300);

  const game = unpackGame(new URL(link).search);
  expect(game.moves.map((m) => m.san)).toEqual(moves.map((m) => m.san));
  expect(game.moves.at(-1)!.fen).toBe(end);
  expect(game.details).toEqual(details);
});

it('keeps the side, and opens links without one as neutral', () => {
  const moves = [{ san: 'e4' }];
  expect(unpackGame(packGame(START, moves, details, 'white')).side).toBe('white');
  expect(unpackGame(packGame(START, moves, null, 'black')).side).toBe('black');
  expect(unpackGame(packGame(START, moves, details)).side).toBeNull();
  expect(unpackGame('m=B&s=nonsense').side).toBeNull();
});

it('keeps the opening of links that were already sent', () => {
  expect(packGame(START, [{ san: 'e4' }, { san: 'e5' }, { san: 'Nf3' }])).toBe('m=BAN');
});

it('keeps a set position, a promotion and odd names', () => {
  const pgn = '[White "Zoë & Co = ?"]\n[Black "李"]\n[SetUp "1"]\n[FEN "4k3/8/8/8/8/8/4p3/K7 b - - 0 40"]\n\n40... e1=N 41. Kb2 *';
  const original = readPgn(pgn);
  const copy = unpackGame(`?${packGame(original.startFen, original.moves, original.details)}`);
  expect(copy.startFen).toBe(original.startFen);
  expect(copy.moves).toEqual(original.moves);
  expect(copy.details).toMatchObject({ white: { name: 'Zoë & Co = ?' }, black: { name: '李' } });
});

it('handles positions with more than 62 legal moves', () => {
  const fen = '3Q4/1Q4Q1/4Q3/2Q4R/Q4Q2/3Q4/1Q4Rp/1K1BBNNk w - - 0 1'; // 218, the most there can be
  const last = new Chess(fen).moves({ verbose: true }).sort((a, b) => (a.from + a.to < b.from + b.to ? 1 : -1))[0];
  expect(unpackGame(packGame(fen, [last])).moves[0].san).toBe(last.san);
});

it.each(['', '?m=', '?m=z', '?m=E*', '?m=E-', '?m=E&f=nonsense', '?w=Anna'])('refuses the broken link %j', (search) => {
  expect(() => unpackGame(search)).toThrow();
});

it('remembers the style, but leaves the usual one out', () => {
  const moves = [{ san: 'e4' }];
  expect(unpackGame(packGame(START, moves, null, null, 'boxing')).style).toBe('boxing');
  expect(packGame(START, moves, null, null, 'classic')).not.toContain('v=');
  expect(unpackGame(packGame(START, moves)).style).toBeNull();
});

it('greets a friend with the turning point, and never with the end', () => {
  const { moves } = longGame(40);
  const game = { startFen: START, moves };
  const greet = (turningPoint?: number) => {
    const { search } = new URL(shareLink('https://chessnarrate.com', game, details, null, turningPoint));
    return greetingFen(unpackGame(search), search);
  };
  expect(greet(30)).toBe(moves[29].fen);
  expect(greet(0)).toBe(START);
  expect(greet()).toBe(moves[19].fen);
  expect(greetingFen(unpackGame(packGame(START, moves)), '?p=nonsense')).toBe(moves[19].fen);
});
