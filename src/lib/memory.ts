// What the commentators remember: a small summary of each analysed game of a player, kept in the visitor's own browser.
// recall() turns the summaries into things that can be said about the next game. The words are in data/memoryLines.ts.
import type { PieceSymbol } from 'chess.js';
import type { MemoryTopic } from '../data/memoryLines';
import { isShortOfTime, startClockOf, type BeatGame } from './beats';
import { findLoose } from './commentary';
import { moveFacts } from './facts';
import { ERRORS, gradeMove, isWhiteToMove, winChance } from './grade';
import type { ImportedGame } from './import';
import type { GameDetails, Side } from './pgn';
import { packGame } from './share';

export type PlayedGame = Pick<ImportedGame, 'id' | 'player' | 'userColor' | 'opponent' | 'opponentRating' | 'outcome' | 'endedAt'>;

// A piece that an error left to be taken, like the knight on f6
interface Hanging {
  piece: PieceSymbol;
  square: string;
}

export interface Summary {
  id: string;
  player: string; // "lichess:anna"
  side: Side;
  outcome: ImportedGame['outcome'];
  endedAt: number; // milliseconds
  opponent: string;
  opponentRating?: number;
  lowest: number; // the player's winning chances at their worst and best, from 1 to 99
  highest: number;
  link: string; // opens the game on this site
  opening?: string; // only the family, like "Sicilian Defense"
  hanging: Hanging[];
  shortOfTime: boolean;
}

export interface Recollection {
  topic: MemoryTopic;
  index?: number; // the half-move it is about. Left out if it's about the whole game.
  hanging?: Hanging;
  count?: number; // how many games, with this one
  games?: number; // how many earlier games
  wins?: number; // and how many of those the player won
}

export interface Memories {
  side: Side; // the player whose earlier games these are
  recollections: Recollection[]; // the best one first
}

const KEY = 'chess-memory';
export const MAX_GAMES = 200;
const APP = 'chess-narrate-history'; // tells our files from others
const RECENT = 9; // earlier games that still count as recent
const FEWEST_GAMES = 3; // before it's worth saying how many were won
const PIECES = ['n', 'b', 'r', 'q'];
const OUTCOMES = ['Won', 'Lost', 'Draw'];

const isSummary = (saved: Summary | null) =>
  !!saved && [saved.id, saved.player].every((text) => typeof text === 'string')
  && ['white', 'black'].includes(saved.side) && OUTCOMES.includes(saved.outcome)
  && typeof saved.opponent === 'string' && /^\/g\/\?/.test(saved.link)
  && [saved.endedAt, saved.lowest, saved.highest].every(Number.isFinite)
  && (saved.opponentRating === undefined || Number.isFinite(saved.opponentRating)) && typeof saved.shortOfTime === 'boolean'
  && (saved.opening === undefined || typeof saved.opening === 'string')
  && Array.isArray(saved.hanging)
  && saved.hanging.every((hanging) => PIECES.includes(hanging?.piece) && /^[a-h][1-8]$/.test(hanging.square));

// Storage can be blocked, or hold something from another version
function load(): Summary[] {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? '[]');
    return Array.isArray(saved) ? saved.filter(isSummary) : [];
  } catch {
    return [];
  }
}

// False if the browser won't keep it. Then the commentators just won't remember it.
function save(summaries: Summary[]): boolean {
  try {
    localStorage.setItem(KEY, JSON.stringify(summaries));
    return true;
  } catch {
    return false;
  }
}

// The errors of one side that left a piece to be taken, and its first move short of time
function look(game: BeatGame, side: Side) {
  const hanging: (Hanging & { index: number })[] = [];
  let shortAt: number | undefined;
  const startClock = startClockOf(game);
  game.moves.forEach((move, index) => {
    const fenBefore = index === 0 ? game.startFen : game.moves[index - 1].fen;
    if (isWhiteToMove(fenBefore) !== (side === 'white')) return;
    if (shortAt === undefined && isShortOfTime(move.clock, startClock)) shortAt = index;
    const graded = gradeMove(index, game);
    if (!graded || !ERRORS.includes(graded.quality)) return;
    const loose = findLoose(moveFacts(fenBefore, move.san));
    if (loose) hanging.push({ index, piece: loose.type, square: loose.square });
  });
  return { hanging, shortAt };
}

const familyOf = (opening?: string) => opening?.split(':')[0];

// Needs every score, so ask when the analysis is done
export function summarise(game: BeatGame, played: PlayedGame, opening?: string, details: GameDetails | null = null): Summary {
  const { id, player, userColor, opponent, opponentRating, outcome, endedAt } = played;
  const { hanging, shortAt } = look(game, userColor);
  const chances = [game.startFen, ...game.moves.map(({ fen }) => fen)].map((fen) => {
    const white = winChance(game.evalCache[fen]);
    return Math.min(99, Math.max(1, Math.round(userColor === 'white' ? white : 100 - white)));
  });
  return {
    id, player, side: userColor, outcome, endedAt, opponent, opponentRating, opening: familyOf(opening),
    lowest: Math.min(...chances), highest: Math.max(...chances),
    link: `/g/?${packGame(game.startFen, game.moves, details, userColor)}`,
    hanging: hanging.map(({ piece, square }) => ({ piece, square })), shortOfTime: shortAt !== undefined,
  };
}

// The games played longest ago go first when there are too many
const newest = (summaries: Summary[]) => [...summaries].sort((a, b) => a.endedAt - b.endedAt).slice(-MAX_GAMES);

// Adds a game, or replaces it if it was there
export function remember(summary: Summary) {
  const others = load().filter(({ id, player }) => id !== summary.id || player !== summary.player);
  save(newest([...others, summary]));
}

// Oldest first
export const rememberedGames = () => load().sort((a, b) => a.endedAt - b.endedAt);

export const forgetGames = (player: string) => save(load().filter((summary) => summary.player !== player));

// The history as a file, to take to another browser. The player is the one whose season is on screen.
export const packHistory = (player: string) => JSON.stringify({ app: APP, version: 1, player, games: load() });

export type Restored =
  | { problem: 'notHistory' | 'notSaved' }
  | { added: number; known: number; dropped: number; player: string | null };

// Adds the games in such a file to the ones here. A game that is here already stays as it is.
export function restoreHistory(text: string): Restored {
  let file: { app?: unknown; player?: unknown; games?: unknown } | null;
  try {
    file = JSON.parse(text);
  } catch {
    return { problem: 'notHistory' };
  }
  if (file?.app !== APP || !Array.isArray(file.games)) return { problem: 'notHistory' };

  const keyOf = ({ id, player }: Summary) => `${player} ${id}`;
  const here = new Map(load().map((summary) => [keyOf(summary), summary]));
  const inFile = new Map(file.games.filter(isSummary).map((summary: Summary) => [keyOf(summary), summary]));
  if (file.games.length && !inFile.size) return { problem: 'notHistory' };
  const fresh = [...inFile].filter(([key]) => !here.has(key)).map(([, summary]) => summary);

  const all = [...here.values(), ...fresh];
  const kept = newest(all);
  if (fresh.length && !save(kept)) return { problem: 'notSaved' };
  return {
    added: fresh.filter((summary) => kept.includes(summary)).length,
    known: inFile.size - fresh.length,
    dropped: all.length - kept.length,
    player: kept.some(({ player }) => player === file.player) ? (file.player as string) : null,
  };
}

const monthOf = (time: number) => new Date(time).getFullYear() * 12 + new Date(time).getMonth();

// What the player's earlier games say about this one. "Earlier" is by when they were played, not when they were opened.
export function recall(game: BeatGame, played: PlayedGame, opening?: string, now = Date.now()): Memories {
  const side = played.userColor;
  const earlier = load()
    .filter(({ id, player, endedAt }) => player === played.player && id !== played.id && endedAt < played.endedAt)
    .sort((a, b) => a.endedAt - b.endedAt);
  const recent = earlier.slice(-RECENT);
  const isThisMonth = monthOf(played.endedAt) === monthOf(now);
  const thisMonth = isThisMonth ? earlier.filter(({ endedAt }) => monthOf(endedAt) === monthOf(now)) : [];

  const { hanging, shortAt } = look(game, side);
  const found: Recollection[] = [];
  const add = (topic: MemoryTopic, before: number, rest: Partial<Recollection>) => {
    if (before) found.push({ topic, count: before + 1, ...rest });
  };

  for (const { index, piece, square } of hanging) {
    const isSame = (summary: Summary) => summary.hanging.some((old) => old.piece === piece && old.square === square);
    const about = { index, hanging: { piece, square } };
    add('sameSquareMonth', thisMonth.filter(isSame).length, about);
    add('sameSquare', earlier.filter(isSame).length, about);
  }
  for (const { index, piece, square } of hanging) {
    add('samePiece', recent.filter((summary) => summary.hanging.some((old) => old.piece === piece)).length, { index, hanging: { piece, square } });
  }
  if (shortAt !== undefined) add('time', recent.filter(({ shortOfTime }) => shortOfTime).length, { index: shortAt });

  const wins = (games: Summary[]) => ({ games: games.length, wins: games.filter(({ outcome }) => outcome === 'Won').length });
  const family = familyOf(opening);
  const sameOpening = earlier.filter((summary) => family && summary.opening === family && summary.side === side);
  if (sameOpening.length > 1) found.push({ topic: 'opening', ...wins(sameOpening) });
  if (earlier.length >= FEWEST_GAMES) found.push({ topic: 'record', ...wins(earlier) });

  // Most telling first, whichever move it is about
  const order: MemoryTopic[] = ['sameSquareMonth', 'sameSquare', 'samePiece', 'time', 'opening', 'record'];
  return { side, recollections: found.sort((a, b) => order.indexOf(a.topic) - order.indexOf(b.topic)) };
}
