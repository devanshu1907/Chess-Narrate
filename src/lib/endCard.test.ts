import { describe, expect, it } from 'vitest';
import { Chess } from 'chess.js';
import { LESSONS } from '../data/lines';
import { findBeats, type BeatGame } from './beats';
import { endCard, moveLabel, starPiece } from './endCard';
import { GAME_NAMES, loadGame } from './fixtures/load';
import { playMove } from './moves';

const cardFor = (game: BeatGame) => endCard(game, findBeats(game), null);
const play = (moves: string, startFen = new Chess().fen()): BeatGame => {
  const chess = new Chess(startFen);
  return { startFen, moves: moves.split(' ').map((san) => playMove(chess, san)), evalCache: {}, bestMovesCache: {} };
};

it.each(GAME_NAMES)('%s has a turning point, a star and a lesson', (name) => {
  const { turningPoint, star, lesson } = cardFor(loadGame(name));
  expect(turningPoint!.before).toBeGreaterThan(turningPoint!.after);
  expect(star.captures + star.checks + star.squares).toBeGreaterThan(0);
  expect(Object.values(LESSONS)).toContain(lesson);
});

describe('the star piece', () => {
  it('counts captures, checks and squares', () => {
    expect(starPiece(play('e4 d5 exd5 Qxd5 Nc3 Qe5+'))).toEqual({
      color: 'b', type: 'q', from: 'd8', captures: 1, checks: 1, squares: 4,
    });
  });

  it('follows a rook through castling', () => {
    expect(starPiece(play('O-O Kd8 Rf8+', '4k3/8/8/8/8/8/8/4K2R w K - 0 1'))).toMatchObject({ type: 'r', from: 'h1', checks: 1, squares: 9 });
  });

  it('follows a pawn after it promotes', () => {
    expect(starPiece(play('a8=Q+ Ke7 Qb7+', '4k3/P7/8/8/8/8/8/4K3 w - - 0 1'))).toMatchObject({ type: 'p', from: 'a7', checks: 2 });
  });

  it('survives en passant, where the captured pawn stands elsewhere', () => {
    expect(starPiece(play('e4 a6 e5 d5 exd6'))).toMatchObject({ from: 'e2', captures: 1 });
  });
});

describe('the headline', () => {
  const details = { white: { name: 'Ann' }, black: { name: 'Bo' } };
  it('says who won, if anybody knows', () => {
    const game = loadGame('sample');
    expect(endCard(game, [], { ...details, result: '0-1' }).headline).toBe('Bo wins');
    expect(endCard(game, [], { ...details, result: '1/2-1/2' }).headline).toBe('A draw');
    expect(endCard(game, [], details).headline).toBeNull();
    expect(endCard(loadGame('opera-game'), [], details).headline).toBe('Ann wins by checkmate');
    expect(endCard(loadGame('game-of-the-century'), [], null).headline).toBe('Black wins by checkmate');
  });
});

describe('the lesson', () => {
  const lesson = (fen: string, san: string, best: string, before: number, after: number) => {
    const game = play(san, fen);
    const scored = { ...game, evalCache: { [fen]: before, [game.moves[0].fen]: after }, bestMovesCache: { [fen]: best } };
    return cardFor(scored).lesson;
  };

  it('fits what went wrong', () => {
    expect(lesson('6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1', 'Kf2', 'a1a8', 9900, 100)).toBe(LESSONS.missedMate);
    expect(lesson('rnbqkbnr/pppp1ppp/8/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R b KQkq - 1 2', 'Qg5', 'b8c6', 30, 900)).toBe(LESSONS.hanging);
    expect(lesson('4k3/8/8/3p4/4P3/8/8/4K3 w - - 0 1', 'Kd2', 'e4d5', 400, 0)).toBe(LESSONS.missedCapture);
    expect(cardFor(play('e4 e5')).lesson).toBe(LESSONS.clean);
  });
});

it('numbers moves the usual way', () => {
  expect(moveLabel('4k3/8/8/8/8/8/8/4K3 w - - 0 12', 'Kd2')).toBe('12. Kd2');
  expect(moveLabel('4k3/8/8/8/8/8/8/4K3 b - - 0 12', 'Kd7')).toBe('12... Kd7');
});
