import { describe, expect, it } from 'vitest';
import { Chess } from 'chess.js';
import { betterMove, gradeMove, isWhiteToMove, winChance } from './grade';

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
// Level 1 test position: Black to move at the very start of the game
const BLACK_FIRST = 'rnbqkbnr/pppp1ppp/8/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R b KQkq - 1 2';

// Grade one move. Scores are centipawns from White's side, as the engine queue stores them.
function grade(fen: string, san: string, before?: number, after?: number, best = '', isOnlyMove = false, bookMoves = 0) {
  const { from, to, san: played, after: fenAfter } = new Chess(fen).move(san);
  const evalCache: Record<string, number> = {};
  if (before !== undefined) evalCache[fen] = before;
  if (after !== undefined) evalCache[fenAfter] = after;
  return gradeMove(0, {
    moves: [{ san: played, from, to, fen: fenAfter, isOnlyMove }],
    startFen: fen,
    evalCache,
    bestMovesCache: best ? { [fen]: best } : {},
    bookMoves,
  });
}

describe('the side that moved', () => {
  it('calls giving away the queen a blunder when Black moves first', () => {
    expect(isWhiteToMove(BLACK_FIRST)).toBe(false);
    expect(grade(BLACK_FIRST, 'Qg5', 30, 800)).toMatchObject({ quality: 'blunder', change: -7.7 });
  });

  it('reads the same swing the other way round for White', () => {
    expect(isWhiteToMove(START)).toBe(true);
    expect(grade(START, 'a3', 30, 800, 'a2a3')).toMatchObject({ quality: 'best', change: 7.7 });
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

  // a3 is a quiet move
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
    expect(grade(START, 'e4', 20, 20, '', true, 1)?.quality).toBe('book');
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
  it('are the ones inside the known opening', () => {
    expect(grade(START, 'e4', 20, 20, 'e2e4', false, 1)?.quality).toBe('book');
    expect(grade(START, 'e4', 20, 20, 'e2e4', false, 0)?.quality).toBe('best');
  });

  it('are still flagged if they lose 5 points or more', () => {
    expect(grade(START, 'e4', 20, -20, '', false, 1)?.quality).toBe('book');
    expect(grade(START, 'e4', 20, -60, '', false, 1)?.quality).toBe('dubious');
  });

  it('need no engine score', () => {
    expect(grade(START, 'e4', undefined, undefined, '', false, 1)).toMatchObject({ quality: 'book', change: 0 });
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

describe('brilliant and only moves', () => {
  // Black to move could take the knight on f7 for the pawn it won
  const SAC = 'r1bqkb1r/ppp2ppp/2n5/3np1N1/2B5/8/PPPP1PPP/RNBQK2R w KQkq - 0 6';
  const after = new Chess(SAC).move('Nxf7').after;

  const verdict = (before: number, score: number, { best = 'g5f7', isSacrifice = true, gap = 0, bookMoves = 0 } = {}) =>
    gradeMove(0, {
      moves: [{ san: 'Nxf7', from: 'g5', to: 'f7', fen: after, isSacrifice }],
      startFen: SAC,
      evalCache: { [SAC]: before, [after]: score },
      bestMovesCache: { [SAC]: best },
      gapCache: { [SAC]: gap },
      bookMoves,
    })?.quality;

  it('needs a real sacrifice', () => {
    expect(verdict(90, 90)).toBe('brilliant');
    expect(verdict(90, 90, { isSacrifice: false })).toBe('best');
  });

  it('needs the best move, or one that costs next to nothing', () => {
    expect(verdict(90, 75, { best: 'd2d4' })).toBe('brilliant');
    expect(verdict(90, 60, { best: 'd2d4' })).not.toBe('brilliant');
    expect(verdict(90, -200)).toBe('blunder');
  });

  it('is not for games already won or lost', () => {
    expect(verdict(900, 900)).toBe('best');
    expect(verdict(-300, -300)).toBe('best');
  });

  it('shows even inside a known opening', () => {
    expect(verdict(90, 90, { bookMoves: 1 })).toBe('brilliant');
    expect(verdict(90, 90, { bookMoves: 1, isSacrifice: false })).toBe('book');
  });

  it('calls it the only move when the next best would be a blunder', () => {
    expect(verdict(90, 90, { isSacrifice: false, gap: 15 })).toBe('only_move');
    expect(verdict(90, 90, { isSacrifice: false, gap: 14 })).toBe('best');
    expect(verdict(90, 90, { isSacrifice: false, gap: 15, best: 'd2d4' })).toBe('unclear');
  });
});

it('does not call a knight the best move when the engine wanted a queen', () => {
  const startFen = '8/P6k/8/8/8/8/8/K7 w - - 0 1';
  const verdict = (san: string) => {
    const move = { san, from: 'a7', to: 'a8', fen: san };
    return gradeMove(0, {
      moves: [move], startFen, evalCache: { [startFen]: 900, [san]: 850 }, bestMovesCache: { [startFen]: 'a7a8q' },
    })!.quality;
  };
  expect(verdict('a8=Q')).toBe('best');
  expect(verdict('a8=N')).not.toBe('best');
});

describe('the better move', () => {
  function better(fen: string, san: string, before: number, after: number, best?: string) {
    const m = new Chess(fen).move(san);
    return betterMove(0, {
      moves: [{ san: m.san, from: m.from, to: m.to, fen: m.after }],
      startFen: fen,
      evalCache: { [fen]: before, [m.after]: after },
      bestMovesCache: best ? { [fen]: best } : {},
    });
  }

  it('is offered for either side once a move costs 5 points', () => {
    expect(better(START, 'a3', 0, -60, 'e2e4')).toEqual({ from: 'e2', to: 'e4' });
    expect(better(BLACK_FIRST, 'Qg5', 30, 800, 'b8c6')).toEqual({ from: 'b8', to: 'c6' });
    expect(better(START, 'a3', 0, -50, 'e2e4')).toBeNull();
  });

  it('is not the move that was played, and waits for the engine', () => {
    expect(better(START, 'a3', 0, -300, 'a2a3')).toBeNull();
    expect(better('8/4P3/8/8/8/k7/8/K7 w - - 0 1', 'e8=N', 900, 0, 'e7e8q')).toBeNull();
    expect(better(START, 'a3', 0, -300)).toBeNull();
  });
});
