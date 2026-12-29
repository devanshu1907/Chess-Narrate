// The broadcast that opens the homepage: Paul Morphy's Opera Game, with its scores already saved
import { Chess } from 'chess.js';
import OPERA_GAME from '../data/opera-game.json';
import TRIES from '../data/opera-tries.json';
import type { BeatGame } from './beats';
import type { GameDetails } from './pgn';
import { openSaved } from './savedGame';

export const SHOWCASE_DETAILS: GameDetails = {
  white: { name: 'Paul Morphy' },
  black: { name: 'Duke Karl and Count Isouard' },
  result: '1-0',
};

// White to play and mate in two
export const SHOWCASE_POSITION = '4kb1r/p2n1ppp/4q3/4p1B1/4P3/1Q6/PPP2PPP/2KR4 w k - 0 16';

// With a score for every move a visitor can try at the stops, worked out by the site's engine at depth 14. So each
// answer is always the same sentence, and has a recording.
export function openShowcase(): BeatGame {
  const game = openSaved(OPERA_GAME);
  const evalCache = { ...game.evalCache };
  for (const [at, scores] of Object.entries(TRIES)) {
    for (const [san, score] of Object.entries(scores)) {
      const chess = new Chess(game.moves[Number(at) - 1].fen);
      chess.move(san);
      evalCache[chess.fen()] = score;
    }
  }
  return { ...game, evalCache };
}
