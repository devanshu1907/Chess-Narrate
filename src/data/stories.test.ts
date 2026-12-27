import { describe, expect, it } from 'vitest';
import { Chess } from 'chess.js';
import { STORIES } from './stories';

// The move each "guess the move" hint describes. If you change a hint, a PGN or a challenge
// number in stories.ts, check that the hint still fits before you change this list.
const CHALLENGES: Record<string, string[]> = {
  'immortal-game': ['Nf5', 'Nxg7+', 'Be7#'],
  'evergreen-game': ['Nf6+', 'Qxd7+', 'Bf5+'],
  'opera-game': ['Rxd7', 'Bxd7+', 'Qb8+'],
  'game-of-the-century': ['Nxe4', 'Rfe8+', 'Be6'],
  'kasparovs-immortal': ['Rxd4', 'Qxd4+', 'b4+'],
  'deep-blue-vs-kasparov': ['Nxe6', 'Bg6+', 'c4'],
};

it('checks every story', () => {
  expect(STORIES.map((s) => s.slug).sort()).toEqual(Object.keys(CHALLENGES).sort());
});

describe.each(STORIES)('$title', (story) => {
  const chess = new Chess();
  chess.loadPgn(story.pgn);
  const played = chess.history();

  it('asks for the moves its hints describe', () => {
    expect(story.challengeMoves.map((i) => played[i])).toEqual(CHALLENGES[story.slug]);
  });

  it('has one hint per challenge', () => {
    expect(Object.keys(story.challengeHints).map(Number)).toEqual(story.challengeMoves);
  });

  it('has one verdict per move', () => {
    expect(story.moveClassifications).toHaveLength(played.length);
  });
});
