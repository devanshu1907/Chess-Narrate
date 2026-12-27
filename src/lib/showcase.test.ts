import { expect, it } from 'vitest';
import { Chess } from 'chess.js';
import { STORIES } from '../data/stories';
import { commentate } from './commentary';
import { openShowcase, SHOWCASE_DETAILS, SHOWCASE_POSITION } from './showcase';
import { packGame, unpackGame } from './share';
import { buildTimeline } from './timeline';
import { findStops } from './yourMove';

const game = openShowcase();

it('is the Opera Game, move for move', () => {
  const chess = new Chess();
  chess.loadPgn(STORIES.find(({ slug }) => slug === 'opera-game')!.pgn);
  expect(game.moves.map(({ san }) => san)).toEqual(chess.history());
});

it('has every score, so the show needs no engine', () => {
  for (const fen of [game.startFen, ...game.moves.map((move) => move.fen)]) expect(game.evalCache[fen]).toBeTypeOf('number');
});

it('gets going at once, and stops for the queen sacrifice on the poster', () => {
  const commentary = commentate(game);
  expect(buildTimeline(game, commentary)[0].before).toBeLessThanOrEqual(1500);
  const queenMove = game.moves.findIndex(({ san }) => san === 'Qb8+');
  expect(findStops(commentary, game)).toContain(queenMove);
  expect(game.moves[queenMove - 1].fen).toBe(SHOWCASE_POSITION);
});

it('can be shared with both names intact', () => {
  const { details } = unpackGame(packGame(game.startFen, game.moves, SHOWCASE_DETAILS));
  expect(details).toMatchObject(SHOWCASE_DETAILS);
});
