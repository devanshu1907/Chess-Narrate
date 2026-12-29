import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { Chess } from 'chess.js';
import { fileOf } from '../data/narratorLines';
import { STORIES } from '../data/stories';
import { commentate } from './commentary';
import { openShowcase, SHOWCASE_DETAILS, SHOWCASE_POSITION } from './showcase';
import { showcaseLines } from './showcaseLines';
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

// If this fails, run scripts/record-narrator.mjs
it('has a recording of everything it can say, and no others', () => {
  for (const [who, lines] of Object.entries(showcaseLines()) as ['caller' | 'analyst', string[]][]) {
    const files = lines.map((line) => fileOf(who, line));
    expect(new Set(files).size).toBe(files.length);
    expect(files.filter((file) => !existsSync(`public/${file}`))).toEqual([]);
    expect(readdirSync(`public/voices/${who}`)).toHaveLength(files.length);
    // 48,000 bits a second, so a file that is far too short for its words was cut off
    for (const line of lines) {
      const pace = line.length / (readFileSync(`public/${fileOf(who, line)}`).length / 6000);
      expect(pace, line).toBeLessThan(26);
      expect(pace, line).toBeGreaterThan(6);
    }
  }
});

it('can be shared with both names intact', () => {
  const { details } = unpackGame(packGame(game.startFen, game.moves, SHOWCASE_DETAILS));
  expect(details).toMatchObject(SHOWCASE_DETAILS);
});
