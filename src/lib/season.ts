// A player's latest games as a story, from the summaries in memory.ts. Every chapter comes with the games that prove it.
import type { PieceSymbol } from 'chess.js';
import type { Summary } from './memory';

export interface Chapter {
  title: string;
  text: string;
  games: Summary[]; // the proof, oldest first
}

export interface Season {
  games: Summary[]; // oldest first
  won: number;
  drawn: number;
  lost: number;
  chapters: Chapter[];
}

export const SEASON_LENGTH = 20;
export const FEWEST_GAMES = 3; // fewer is no season yet

const NEARLY_LOST = 25; // points of winning chance
const NEARLY_WON = 75;
const STREAK = 3;
const NAMES: Partial<Record<PieceSymbol, string>> = { n: 'knight', b: 'bishop', r: 'rook', q: 'queen' };
const NUMBERS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];

const count = (amount: number, thing: string) => `${NUMBERS[amount] ?? amount} ${thing}${amount === 1 ? '' : 's'}`;
const capital = (text: string) => text[0].toUpperCase() + text.slice(1);
const opponentOf = ({ opponent, opponentRating }: Summary) => `${opponent}${opponentRating ? ` (${opponentRating})` : ''}`;
const isWin = ({ outcome }: Summary) => outcome === 'Won';
const isLoss = ({ outcome }: Summary) => outcome === 'Lost';

// The highest value wins, and the later game if two are level
const top = (games: Summary[], value: (game: Summary) => number) =>
  games.reduce<Summary | null>((best, game) => (!best || value(game) >= value(best) ? game : best), null);

function groups(games: Summary[], keysOf: (game: Summary) => string[]) {
  const found = new Map<string, Summary[]>();
  for (const game of games) {
    for (const key of new Set(keysOf(game))) found.set(key, [...(found.get(key) ?? []), game]);
  }
  return [...found].map(([key, group]) => ({ key, group }));
}

// An opening with one colour
const openings = (games: Summary[]) => groups(games, ({ opening, side }) => (opening ? [`${opening}|${side}`] : []))
  .map(({ key, group }) => ({ name: key.split('|')[0], side: group[0].side, group }));

function bestWin(games: Summary[]): Chapter | null {
  const win = top(games.filter((game) => isWin(game) && game.opponentRating), ({ opponentRating }) => opponentRating!);
  return win && { title: 'The best win', text: `You beat ${opponentOf(win)}. Nobody you beat this season had a higher rating.`, games: [win] };
}

function comeback(games: Summary[]): Chapter | null {
  const game = top(games.filter((game) => isWin(game) && game.lowest <= NEARLY_LOST), ({ lowest }) => -lowest);
  return game && {
    title: 'The comeback', games: [game],
    text: `Against ${opponentOf(game)} your winning chances were down to ${game.lowest}%. You won anyway.`,
  };
}

function gotAway(games: Summary[]): Chapter | null {
  const game = top(games.filter((game) => isLoss(game) && game.highest >= NEARLY_WON), ({ highest }) => highest);
  return game && {
    title: 'The one that got away', games: [game],
    text: `Against ${opponentOf(game)} you had a ${game.highest}% chance. It still ended in a loss.`,
  };
}

function streak(games: Summary[]): Chapter | null {
  let best: Summary[] = [];
  let run: Summary[] = [];
  for (const game of games) {
    run = isWin(game) ? [...run, game] : [];
    if (run.length >= best.length) best = run;
  }
  return best.length < STREAK ? null
    : { title: 'The streak', text: `${capital(count(best.length, 'win'))} in a row, among the games you opened here.`, games: best };
}

function nemesis(games: Summary[]): Chapter | null {
  const beaten = openings(games)
    .map((opening) => ({ ...opening, losses: opening.group.filter(isLoss) }))
    .filter(({ group, losses }) => losses.length >= 2 && losses.length > group.length / 2)
    .sort((a, b) => b.losses.length - a.losses.length || a.group.length - b.group.length)[0];
  return beaten && {
    title: 'The opening that keeps beating you', games: beaten.losses,
    text: `${beaten.name} with ${beaten.side}: ${count(beaten.group.length, 'game')}, ${NUMBERS[beaten.losses.length] ?? beaten.losses.length} losses.`,
  };
}

function friend(games: Summary[]): Chapter | null {
  const good = openings(games)
    .map((opening) => ({ ...opening, wins: opening.group.filter(isWin) }))
    .filter(({ group, wins }) => wins.length >= 2 && wins.length > group.length / 2)
    .sort((a, b) => b.wins.length - a.wins.length || a.group.length - b.group.length)[0];
  return good && {
    title: 'The opening on your side', games: good.wins,
    text: `${good.name} with ${good.side}: ${count(good.group.length, 'game')}, ${count(good.wins.length, 'win')}.`,
  };
}

function habit(games: Summary[]): Chapter | null {
  const worst = groups(games, ({ hanging }) => hanging.map(({ piece }) => piece))
    .filter(({ group }) => group.length >= 2)
    .sort((a, b) => b.group.length - a.group.length)[0];
  return worst && {
    title: 'The habit to break', games: worst.group,
    text: `In ${count(worst.group.length, 'game')}, a mistake left your ${NAMES[worst.key as PieceSymbol]} to be taken.`,
  };
}

function clock(games: Summary[]): Chapter | null {
  const short = games.filter(({ shortOfTime }) => shortOfTime);
  return short.length < 2 ? null
    : { title: 'The clock', text: `You ran short of time in ${count(short.length, 'game')}.`, games: short };
}

// Null until there are enough games
export function season(summaries: Summary[]): Season | null {
  const games = [...summaries].sort((a, b) => a.endedAt - b.endedAt).slice(-SEASON_LENGTH);
  if (games.length < FEWEST_GAMES) return null;
  const won = games.filter(isWin).length;
  const lost = games.filter(isLoss).length;
  return {
    games, won, lost, drawn: games.length - won - lost,
    chapters: [bestWin, comeback, streak, friend, nemesis, gotAway, habit, clock]
      .map((chapter) => chapter(games)).filter((chapter) => !!chapter),
  };
}
