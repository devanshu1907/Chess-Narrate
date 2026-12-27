import { describe, expect, it } from 'vitest';
import { Chess } from 'chess.js';
import { gradeMove, isMoveBook, isWhiteToMove } from './grade';

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
// Level 1 test position: Black to move at the very start of the game
const BLACK_FIRST = 'rnbqkbnr/pppp1ppp/8/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R b KQkq - 1 2';

// Grade one move. Scores are centipawns from White's side, as the engine queue stores them.
function grade(fen: string, san: string, before?: number, after?: number, best = '', isOnlyMove = false) {
  const { from, to, san: played, after: fenAfter } = new Chess(fen).move(san);
  const evalCache: Record<string, number> = {};
  if (before !== undefined) evalCache[fen] = before;
  if (after !== undefined) evalCache[fenAfter] = after;
  return gradeMove(0, {
    moves: [{ san: played, from, to, fen: fenAfter, isOnlyMove }],
    startFen: fen,
    evalCache,
    bestMovesCache: best ? { [fen]: best } : {},
  });
}

describe('the side that moved', () => {
  it('calls giving away the queen a blunder when Black moves first', () => {
    expect(isWhiteToMove(BLACK_FIRST)).toBe(false);
    expect(grade(BLACK_FIRST, 'Qg5', 30, 800)).toMatchObject({ quality: 'blunder', change: -7.7 });
  });

  it('reads the same swing the other way round for White', () => {
    expect(isWhiteToMove(START)).toBe(true);
    expect(grade(START, 'a3', 30, 800, 'a2a3')).toMatchObject({ quality: 'brilliant', change: 7.7 });
    expect(grade(START, 'a3', 30, -740)).toMatchObject({ quality: 'blunder', change: -7.7 });
  });

  it('takes the position before a later move from the move before it', () => {
    const chess = new Chess();
    const moves = ['a3', 'a6', 'h3'].map((san) => {
      const m = chess.move(san);
      return { san: m.san, from: m.from, to: m.to, fen: m.after };
    });
    const evalCache = { [START]: 900, [moves[0].fen]: 0, [moves[1].fen]: 300, [moves[2].fen]: 50 };
    const game = { moves, startFen: START, evalCache, bestMovesCache: {} };
    expect(gradeMove(1, game)).toMatchObject({ quality: 'blunder', change: -3 });
    expect(gradeMove(2, game)).toMatchObject({ quality: 'blunder', change: -2.5 });
  });
});

describe('verdict cut-offs', () => {
  // a3 is a quiet move, and 1. a3 is not on the book list
  it.each([
    [-200, 'blunder'],
    [-199, 'mistake'],
    [-80, 'mistake'],
    [-79, 'dubious'],
    [-50, 'dubious'],
    [-49, 'good'],
    [-16, 'good'],
    [-15, 'excellent'],
    [-1, 'excellent'],
    [0, 'best'],
  ])('a change of %i is %s', (change, quality) => {
    // From +500, so "unclear" (a level position) stays out of the way
    expect(grade(START, 'a3', 500, 500 + change)?.quality).toBe(quality);
  });

  it('calls a small change in a level position unclear, unless it was the best move', () => {
    expect(grade(START, 'a3', 20, 10)?.quality).toBe('unclear');
    expect(grade(START, 'a3', 20, 10, 'a2a3')?.quality).toBe('best');
  });

  it('calls a check that drops a little interesting', () => {
    const fen = 'rnbqkbnr/ppp1pppp/8/3p4/4P3/P7/1PPP1PPP/RNBQKBNR w KQkq - 0 3';
    expect(grade(fen, 'Bb5+', 500, 460)?.quality).toBe('interesting');
  });

  it('puts "only move" ahead of everything but book', () => {
    expect(grade(START, 'a3', 500, 0, '', true)?.quality).toBe('only_move');
    expect(grade(START, 'e4', 500, 0, '', true)?.quality).toBe('book');
  });

  it('waits for both scores', () => {
    expect(grade(START, 'a3', undefined, 10)).toBeNull();
    expect(grade(START, 'a3', 10, undefined)).toBeNull();
  });

  it('has no verdict for a move that does not exist', () => {
    const game = { moves: [], startFen: START, evalCache: {}, bestMovesCache: {} };
    expect(gradeMove(-1, game)).toBeNull();
    expect(gradeMove(0, game)).toBeNull();
  });
});

describe('book moves', () => {
  it('counts listed moves only in the first ten half-moves', () => {
    const moves = Array.from({ length: 11 }, () => ({ san: 'Nf3' }));
    expect(isMoveBook(9, moves)).toBe(true);
    expect(isMoveBook(10, moves)).toBe(false);
    expect(isMoveBook(0, [{ san: 'a3' }])).toBe(false);
  });

  it('needs no engine score', () => {
    expect(grade(START, 'e4')).toMatchObject({ quality: 'book', change: 0 });
  });
});
