import { report } from './events';

// Gets a player's latest games straight from Chess.com's or Lichess's public API. No key and no server of ours involved.
export const SITES = { chesscom: 'Chess.com', lichess: 'Lichess' };
export type Site = keyof typeof SITES;

export interface ImportedGame {
  id: string;
  player: string; // see playerId
  pgn: string;
  userColor: 'white' | 'black';
  opponent: string;
  opponentRating?: number;
  outcome: 'Won' | 'Lost' | 'Draw';
  speed: string; // "blitz", "rapid", ...
  endedAt: number; // milliseconds
}

// "lichess:anna". Neither site cares about capitals.
export const playerId = (site: Site, name: string) => `${site}:${name.trim().replace(/^@/, '').toLowerCase()}`;

// Its message is written for the visitor
export class ImportError extends Error {}

const CHESSCOM = 'https://api.chess.com/pub/player/';
export const WANTED = 20;
const MAX_MONTHS = 6; // a month can hold no standard games, so look a little further back, but not forever

interface ChesscomPlayer {
  username: string;
  rating?: number;
  result: string;
}

export interface ChesscomGame {
  url: string;
  pgn?: string;
  rules: string;
  time_class: string;
  end_time: number; // seconds
  white: ChesscomPlayer;
  black: ChesscomPlayer;
}

// Returns the reply with parse applied to its text.
async function get<T>(site: Site, url: string, user: string, parse: (text: string) => T, headers?: HeadersInit): Promise<T> {
  const name = SITES[site];
  let res: Response;
  try {
    res = await fetch(url, { headers, signal: AbortSignal.timeout(15000) });
  } catch {
    report('import');
    throw new ImportError(`Couldn't reach ${name}. Check your connection and try again.`);
  }
  if (res.status === 404) throw new ImportError(`${name} has no player called "${user}". Check the spelling and the site.`);
  if (!res.ok) report('import');
  if (res.status === 429) throw new ImportError(`${name} is busy. Wait a minute and try again.`);
  if (!res.ok) throw new ImportError(`${name} didn't answer properly (error ${res.status}). Try again later.`);
  try {
    return parse(await res.text());
  } catch {
    report('import');
    throw new ImportError(`${name}'s answer was cut short. Try again.`);
  }
}

// One month as Chess.com sends it (oldest first), as a list with the newest first. Variants are left out.
export function fromChesscomMonth(games: ChesscomGame[], user: string): ImportedGame[] {
  return games
    .filter((game) => game.rules === 'chess' && game.pgn)
    .map((game): ImportedGame => {
      const userColor = game.black.username.toLowerCase() === user.toLowerCase() ? 'black' : 'white';
      const [me, opponent] = userColor === 'white' ? [game.white, game.black] : [game.black, game.white];
      return {
        id: game.url,
        player: playerId('chesscom', user),
        pgn: game.pgn!,
        userColor,
        opponent: opponent.username,
        opponentRating: opponent.rating,
        outcome: me.result === 'win' ? 'Won' : opponent.result === 'win' ? 'Lost' : 'Draw',
        speed: game.time_class,
        endedAt: game.end_time * 1000,
      };
    })
    .sort((a, b) => b.endedAt - a.endedAt);
}

async function chesscomGames(user: string): Promise<ImportedGame[]> {
  const base = CHESSCOM + encodeURIComponent(user.toLowerCase());
  const { archives = [] }: { archives?: string[] } = await get('chesscom', `${base}/games/archives`, user, JSON.parse);
  const found: ImportedGame[] = [];
  for (const month of archives.slice(-MAX_MONTHS).reverse()) {
    // Only the "2026/12" at the end is used, so a reply can't send the visitor's browser anywhere else
    const date = month.match(/\d{4}\/\d{2}$/)?.[0];
    if (!date) continue;
    const { games = [] }: { games?: ChesscomGame[] } = await get('chesscom', `${base}/games/${date}`, user, JSON.parse);
    found.push(...fromChesscomMonth(games, user));
    if (found.length >= WANTED) break;
  }
  return found;
}

interface LichessPlayer {
  user?: { name: string }; // left out for the computer and for players without an account
  aiLevel?: number;
  rating?: number;
}

export interface LichessGame {
  id: string;
  variant: string;
  speed: string;
  status: string;
  lastMoveAt: number; // milliseconds
  winner?: 'white' | 'black';
  players: { white: LichessPlayer; black: LichessPlayer };
  moves?: string;
  pgn?: string;
}

// Lichess sends the newest first. Variants and games that never got going are left out.
export function fromLichess(games: LichessGame[], user: string): ImportedGame[] {
  return games
    .filter((game) => ['standard', 'fromPosition'].includes(game.variant) && game.status !== 'aborted' && game.moves && game.pgn)
    .map((game): ImportedGame => {
      const userColor = game.players.black.user?.name.toLowerCase() === user.toLowerCase() ? 'black' : 'white';
      const opponent = game.players[userColor === 'white' ? 'black' : 'white'];
      return {
        id: game.id,
        player: playerId('lichess', user),
        pgn: game.pgn!,
        userColor,
        opponent: opponent.user?.name ?? (opponent.aiLevel ? `Computer level ${opponent.aiLevel}` : 'Anonymous'),
        opponentRating: opponent.rating,
        outcome: !game.winner ? 'Draw' : game.winner === userColor ? 'Won' : 'Lost',
        speed: game.speed,
        endedAt: game.lastMoveAt,
      };
    });
}

async function lichessGames(user: string): Promise<ImportedGame[]> {
  const options = new URLSearchParams({
    max: String(WANTED),
    clocks: 'true',
    pgnInJson: 'true',
    perfType: 'ultraBullet,bullet,blitz,rapid,classical,correspondence', // no variants
  });
  // One game per line
  const parse = (text: string): LichessGame[] => text.split('\n').filter((line) => line.trim()).map((line) => JSON.parse(line));
  const url = `https://lichess.org/api/games/user/${encodeURIComponent(user)}?${options}`;
  return fromLichess(await get('lichess', url, user, parse, { Accept: 'application/x-ndjson' }), user);
}

export async function lichessGamePgn(id: string): Promise<string> {
  try {
    const res = await fetch(`https://lichess.org/game/export/${id}?clocks=true&evals=false`, {
      headers: { Accept: 'application/x-chess-pgn' },
      signal: AbortSignal.timeout(15000),
    });
    if (res.ok) return await res.text();
    if (res.status !== 404) report('import');
  } catch {
    // Browsers hide Lichess's "not found" for a game, so it looks the same as having no connection. That is why it isn't counted.
  }
  throw new ImportError("Lichess didn't send this game. Check the link and your connection, then try again.");
}

export async function latestGames(site: Site, username: string): Promise<ImportedGame[]> {
  const user = username.trim().replace(/^@/, '');
  if (!user) throw new ImportError(`Type a ${SITES[site]} username first.`);
  const found = await (site === 'lichess' ? lichessGames(user) : chesscomGames(user));
  if (found.length === 0) throw new ImportError(`No recent standard games found for "${user}".`);
  return found.slice(0, WANTED);
}
