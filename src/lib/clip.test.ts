import { describe, expect, it } from 'vitest';
import { Chess } from 'chess.js';
import type { BeatGame } from './beats';
import { ANSWER, captionAt, CLIP_LENGTH, ENDING, planClip, QUESTION, showsArrow } from './clip';
import { commentate } from './commentary';
import { GAME_NAMES, loadGame } from './fixtures/load';
import { playMove } from './moves';
import { findStops } from './yourMove';

const plan = (game: BeatGame) => planClip(game, commentate(game), null, 'white');

describe.each(GAME_NAMES)('%s', (name) => {
  const game = loadGame(name);
  const clip = plan(game);

  it('leads up to the key move without a gap, and stops before it', () => {
    expect(clip.moves.map(({ index }) => index)).toEqual(clip.moves.map((_, i) => clip.startIndex + 1 + i));
    const key = clip.moves.at(-1)!;
    expect(key.at).toBe(ANSWER);
    expect(clip.moves.at(-2)!.at).toBeLessThan(QUESTION - 500);
    expect(findStops(commentate(game), game)).toContain(key.index);
  });

  it('asks for the side that is to move', () => {
    const { index } = clip.moves.at(-1)!;
    const isWhite = new Chess(game.moves[index - 1].fen).turn() === 'w';
    expect(clip.question[0]).toBe(`${isWhite ? 'White' : 'Black'} to move.`);
  });

  it('never gives the answer away early', () => {
    for (let time = 0; time < ANSWER; time += 100) {
      expect(captionAt(clip, time).kind).not.toBe('comment');
      expect(showsArrow(time)).toBe(false);
    }
  });
});

it('says the same as the broadcast, for the side it cheers for', () => {
  const game = loadGame('opera-game');
  const commentary = commentate(game, 'black');
  const clip = planClip(game, commentary, null, 'black');
  const said = commentary.find(({ index }) => index === clip.moves.at(-1)!.index)!;
  expect(captionAt(clip, ENDING - 1)).toEqual({ kind: 'comment', caller: said.caller, analyst: said.analyst });
  expect(captionAt(clip, CLIP_LENGTH - 1)).toMatchObject({ kind: 'ending', lines: ['White wins by checkmate', expect.any(String)] });
});

it('copes with a quiet game, a single move, and names', () => {
  const chess = new Chess();
  const game: BeatGame = { startFen: chess.fen(), moves: [playMove(chess, 'e4')], evalCache: {}, bestMovesCache: {} };
  const clip = planClip(game, [], { white: { name: 'Ann' }, black: { name: 'Bo' } }, 'white');
  expect(clip).toMatchObject({ title: 'Ann v Bo', startIndex: -1, moves: [{ index: 0 }], caller: 'Pawn to e4.', analyst: '', better: null });
  expect(clip.question).toEqual(['White to move.']);
});
