// For the tests: the sample game and the six stories, scored by the site's engine at depth 14
import OPERA_GAME from '../../data/opera-game.json'; // kept there because the homepage plays it
import type { BeatGame } from '../beats';
import { openSaved } from '../savedGame';
import OTHERS from './game-scores.json';

export const GAMES = [...OTHERS, OPERA_GAME];
export const GAME_NAMES = GAMES.map(({ name }) => name);

export const loadGame = (name: string): BeatGame => openSaved(GAMES.find((game) => game.name === name)!);
