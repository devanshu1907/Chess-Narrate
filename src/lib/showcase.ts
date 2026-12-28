// The broadcast that opens the homepage: Paul Morphy's Opera Game, with its scores already saved
import OPERA_GAME from '../data/opera-game.json';
import type { GameDetails } from './pgn';
import { openSaved } from './savedGame';

export const SHOWCASE_DETAILS: GameDetails = {
  white: { name: 'Paul Morphy' },
  black: { name: 'Duke Karl and Count Isouard' },
  result: '1-0',
};

// White to play and mate in two
export const SHOWCASE_POSITION = '4kb1r/p2n1ppp/4q3/4p1B1/4P3/1Q6/PPP2PPP/2KR4 w k - 0 16';

export const openShowcase = () => openSaved(OPERA_GAME);
