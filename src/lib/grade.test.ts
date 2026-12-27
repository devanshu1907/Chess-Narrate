import { describe, expect, it } from 'vitest';
import { Chess } from 'chess.js';
import { gradeMove, isMoveBook, isWhiteToMove, winChance } from './grade';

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
  // The score at which White has this chance of winning (winChance, backwards)
  const scoreFor = (chance: number) => Math.log(chance / (100 - chance)) / 0.00368208;

  // a3 is a quiet move, and 1. a3 is not on the book list
  it.each([
    [15.01, 'blunder'],
    [14.99, 'mistake'],
    [10.01, 'mistake'],
    [9.99, 'dubious'],
    [5.01, 'dubious'],
    [4.99, 'good'],
    [1.51, 'good'],
    [1.49, 'excellent'],
    [0, 'best'],
  ])('losing %f points of winning chance is %s', (lost, quality) => {
    // From 80%, so "unclear" (a level position) stays out of the way
    expect(grade(START, 'a3', scoreFor(80), scoreFor(80 - lost))?.quality).toBe(quality);
  });

  it('cares about a pawn in a level game, not in a won one', () => {
    expect(grade(START, 'a3', 50, -70)?.label).toBe('Mistake');
    expect(grade(START, 'a3', 1200, 1080)?.label).toBe('Excellent');
  });

  it("flags the engine's first choice too, if the next search shows it was wrong", () => {
    expect(grade(START, 'a3', 100, -100, 'a2a3')?.quality).toBe('blunder');
  });

  it('calls a small change in a level position unclear, unless it was the best move', () => {
    expect(grade(START, 'a3', 20, 10)?.quality).toBe('unclear');
    expect(grade(START, 'a3', 20, 10, 'a2a3')?.quality).toBe('best');
  });

  it('calls a check that drops a little interesting', () => {
    const fen = 'rnbqkbnr/ppp1pppp/8/3p4/4P3/P7/1PPP1PPP/RNBQKBNR w KQkq - 0 3';
    expect(grade(fen, 'Bb5+', 0, -40)?.quality).toBe('interesting');
  });

  it('puts "only move" ahead of everything but book', () => {
    expect(grade(START, 'a3', 500, 0, '', true)?.quality).toBe('only_move');
    expect(grade(START, 'e4', 20, 20, '', true)?.quality).toBe('book');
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

  it('still flags a listed move that loses 5 points or more', () => {
    expect(grade(START, 'e4', 20, -20)?.quality).toBe('book');
    expect(grade(START, 'e4', 20, -60)?.quality).toBe('dubious');
  });

  it('needs no engine score', () => {
    expect(grade(START, 'e4')).toMatchObject({ quality: 'book', change: 0 });
  });
});

describe('winning chances', () => {
  it('follows the Lichess formula', () => {
    expect(winChance(0)).toBe(50);
    expect(winChance(100)).toBeCloseTo(59.1, 1);
    expect(winChance(-100)).toBeCloseTo(40.9, 1);
    expect(winChance(9900)).toBeCloseTo(100, 5);
  });

  it("flags the same three moves as Lichess's scores in the sample game", () => {
    const chess = new Chess();
    chess.loadPgn(
      '1. e4 e5 2. Nf3 Nc6 3. Bc4 Nf6 4. Ng5 d5 5. exd5 Nxd5 6. Nxf7 Kxf7 7. Qf3+ Ke6 8. Nc3 Nce7 9. d4 c6 ' +
      '10. Bg5 h6 11. Bxe7 Bxe7 12. O-O-O Rf8 13. Qe4 Bg5+ 14. Kb1 Rf4 15. Qxe5+ Kf7 16. Nxd5 cxd5 17. Bxd5+ Kf8 *'
    );
    const moves = chess.history({ verbose: true }).map((m) => ({ san: m.san, from: m.from, to: m.to, fen: m.after }));
    // From the Lichess cloud analysis, December 2026: the start position, then one score per move
    const scores = [
      19, 18, 22, 18, 22, 7, 22, 19, 0, 0, 67, 88, 87, 86, 59, 63, 235, 223,
      240, 50, 45, 41, 48, 0, 0, 0, 0, 0, 0, 0, 0, 0, 9, 0, 0,
    ];
    const evalCache = Object.fromEntries([START, ...moves.map((m) => m.fen)].map((fen, i) => [fen, scores[i]]));
    const flagged = moves.flatMap((m, i) => {
      const verdict = gradeMove(i, { moves, startFen: START, evalCache, bestMovesCache: {} })!;
      return ['dubious', 'mistake', 'blunder'].includes(verdict.quality) ? [`${m.san}: ${verdict.label}`] : [];
    });
    expect(flagged).toEqual(['Nxd5: Inaccuracy', 'Ne7: Mistake', 'Bg5: Blunder']);
  });
});
