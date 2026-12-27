import { describe, expect, it } from 'vitest';
import { formatClock, PgnError, readPgn } from './pgn';

const CHESSCOM = `[Event "Live Chess"]
[Site "Chess.com"]
[White "Anna"]
[Black "Ben"]
[Result "1-0"]
[WhiteElo "1510"]
[BlackElo "1498"]
[TimeControl "300"]
[Link "https://www.chess.com/game/live/1"]

1. e4 {[%clk 0:04:58.4]} 1... e5 {[%clk 0:04:57]} 2. Nf3 {[%clk 0:04:50.7]} 1-0`;

const LICHESS = `[Event "rated blitz game"]
[Site "https://lichess.org/abcdefgh"]
[White "Cleo"]
[Black "Dan"]
[Result "1/2-1/2"]
[WhiteElo "2389"]
[BlackElo "?"]
[Variant "Standard"]
[TimeControl "300+3"]

1. d4 { [%eval 0.08] [%clk 0:02:30] } 1... d5 { [%eval 0.07] [%clk 0:05:00] } 1/2-1/2`;

const FEN = '4k3/8/8/8/8/8/4p3/K7 b - - 0 40';
const FROM_POSITION = `[White "Eve"]
[Black "Finn"]
[Result "*"]
[Variant "From Position"]
[SetUp "1"]
[FEN "${FEN}"]

40... e1=Q+ 41. Kb2 *`;

describe('readPgn', () => {
  it('reads names, ratings, result and clocks from Chess.com', () => {
    const { details, moves } = readPgn(CHESSCOM);
    expect(details).toEqual({
      white: { name: 'Anna', rating: '1510' },
      black: { name: 'Ben', rating: '1498' },
      result: '1-0',
      startClock: 300,
    });
    expect(moves.map((m) => m.clock)).toEqual([298.4, 297, 290.7]);
  });

  it('reads the same from Lichess, beside its engine scores', () => {
    const { details, moves } = readPgn(LICHESS);
    expect(details).toEqual({
      white: { name: 'Cleo', rating: '2389' },
      black: { name: 'Dan', rating: undefined },
      result: '1/2-1/2',
      startClock: 300,
    });
    expect(moves.map((m) => m.clock)).toEqual([150, 300]);
  });

  it('starts from the position in the PGN', () => {
    const { startFen, moves, details } = readPgn(FROM_POSITION);
    expect(startFen).toBe(FEN);
    expect(moves.map((m) => m.san)).toEqual(['e1=Q+', 'Kb2']);
    expect(details?.result).toBeUndefined();
  });

  it('has no details for bare moves', () => {
    expect(readPgn('1. e4 e5').details).toBeNull();
  });

  it('has no starting clock for daily games', () => {
    expect(readPgn('[White "Anna"]\n[TimeControl "1/86400"]\n\n1. e4 *').details?.startClock).toBeUndefined();
  });

  it('says why a variant or an empty game will not open', () => {
    expect(() => readPgn('[Variant "Chess960"]\n\n1. e4 *')).toThrow(PgnError);
    expect(() => readPgn('[White "Anna"]\n[Result "1-0"]\n\n1-0')).toThrow('no moves');
  });

  it('names a move that is not legal, and explains text it cannot read', () => {
    expect(() => readPgn('1. e4 e5 2. Nf4')).toThrow('"Nf4" isn\'t a legal move');
    expect(() => readPgn('1. e4 {no end')).toThrow(PgnError);
  });
});

it('formats clocks', () => {
  expect([293.6, 9.9, 3600, 259179].map(formatClock)).toEqual(['4:53', '0:09', '1:00:00', '71:59:39']);
});
