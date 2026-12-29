import { expect, it } from 'vitest';
import { Chess } from 'chess.js';
import { STORIES } from '../data/stories';
import { playMove, premovesFrom, targetsFrom } from './moves';

const SAMPLE =
  '1. e4 e5 2. Nf3 Nc6 3. Bc4 Nf6 4. Ng5 d5 5. exd5 Nxd5 6. Nxf7 Kxf7 7. Qf3+ Ke6 8. Nc3 Nce7 9. d4 c6 ' +
  '10. Bg5 h6 11. Bxe7 Bxe7 12. O-O-O Rf8 13. Qe4 Bg5+ 14. Kb1 Rf4 15. Qxe5+ Kf7 16. Nxd5 cxd5 17. Bxd5+ Kf8 *';

function sacrifices(pgn: string) {
  const game = new Chess();
  game.loadPgn(pgn);
  const board = new Chess();
  return game.history().flatMap((san) => (playMove(board, san).isSacrifice ? [san] : []));
}

const story = (slug: string) => sacrifices(STORIES.find((s) => s.slug === slug)!.pgn);

it('sees the knight given up on f7, and not the recapture on d5', () => {
  const found = sacrifices(SAMPLE);
  expect(found).toContain('Nxf7');
  expect(found).not.toContain('cxd5');
  expect(found).not.toContain('Kf7'); // a knight is loose on d5, but the king move isn't giving it up
});

it('sees the famous sacrifices', () => {
  expect(story('opera-game')).toEqual(expect.arrayContaining(['Nxb5', 'Rxd7', 'Qb8+']));
  expect(story('evergreen-game')).toEqual(expect.arrayContaining(['Qxd7+']));
  expect(story('game-of-the-century')).toEqual(expect.arrayContaining(['Be6']));
  expect(story('kasparovs-immortal')).toEqual(expect.arrayContaining(['Rxd4']));
});

it('does not call an even trade or a pawn offer a sacrifice', () => {
  const trade = new Chess('4k3/3q4/8/8/8/8/3Q4/3RK3 w - - 0 1');
  expect(playMove(trade, 'Qxd7+').isSacrifice).toBe(false);
  const gambit = new Chess();
  gambit.loadPgn('1. e4 e5');
  expect(playMove(gambit, 'f4').isSacrifice).toBe(false);
});

it('ignores a capture by a pinned piece', () => {
  // On e5 the rook could be taken by the d7 knight, but only if the queen on d1 isn't pinning it to the king
  const pinned = new Chess('3k4/3n4/8/8/8/8/8/3QR1K1 w - - 0 1');
  expect(playMove(pinned, 'Re5').isSacrifice).toBe(false);
  const free = new Chess('2k5/3n4/8/8/8/8/8/3QR1K1 w - - 0 1');
  expect(playMove(free, 'Re5').isSacrifice).toBe(true);
});

it('leaves the board as it was after the move', () => {
  const chess = new Chess();
  chess.loadPgn('1. e4 e5 2. Nf3 Nc6 3. Bc4 Nf6 4. Ng5 d5 5. exd5 Nxd5');
  const { fen } = playMove(chess, 'Nxf7');
  expect(chess.fen()).toBe(fen);
  expect(chess.history().at(-1)).toBe('Nxf7');
});

it('lists where a tapped piece can go', () => {
  const start = new Chess().fen();
  expect(Object.keys(targetsFrom(start, 'g1')!).sort()).toEqual(['f3', 'h3']);
  expect(targetsFrom(start, 'a1')).toEqual({}); // White's, but boxed in
  expect(targetsFrom(start, 'e7')).toBeNull(); // not Black's turn
  expect(targetsFrom(start, 'e4')).toBeNull();
});

it('lists where a piece might go after the opponent has moved', () => {
  const blacksTurn = 'r3k2r/8/8/8/8/8/P6P/R3K2R b KQkq - 0 1';
  expect(Object.keys(premovesFrom(blacksTurn, 'a2')!).sort()).toEqual(['a3', 'a4', 'b3']); // b3 may hold a piece by then
  expect(Object.keys(premovesFrom(blacksTurn, 'e1')!).sort()).toEqual(['c1', 'd1', 'd2', 'e2', 'f1', 'f2', 'g1']);
  expect(premovesFrom(blacksTurn, 'a1')!.a8).toEqual({ isCapture: true, isPromotion: false }); // past its own pawn
  expect(premovesFrom(blacksTurn, 'a1')!.b2).toBeUndefined();
  expect(premovesFrom(blacksTurn, 'e8')).toBeNull(); // it's Black's turn, so that would be a move
  expect(premovesFrom(blacksTurn, 'e4')).toBeNull();
  expect(premovesFrom('4k3/P7/8/8/8/8/8/4K3 b - - 0 1', 'a7')!.b8.isPromotion).toBe(true);
  expect(Object.keys(premovesFrom('4k3/8/8/8/8/8/8/N3K3 b - - 0 1', 'a1')!).sort()).toEqual(['b3', 'c2']);
});

it('marks captures, en passant and promotions', () => {
  expect(targetsFrom('1n2k3/P7/8/8/8/8/8/4K3 w - - 0 1', 'a7')).toEqual({
    a8: { isCapture: false, isPromotion: true },
    b8: { isCapture: true, isPromotion: true },
  });
  expect(targetsFrom('4k3/8/8/3pP3/8/8/8/4K3 w - d6 0 1', 'e5')!.d6.isCapture).toBe(true);
});
