// Gets a player's latest games straight from Chess.com's public API. No key and no server of ours involved.
export interface ImportedGame {
  id: string;
  pgn: string;
  userColor: 'white' | 'black';
  opponent: string;
  opponentRating?: number;
  outcome: 'Won' | 'Lost' | 'Draw';
  speed: string; // "blitz", "rapid", ...
  endedAt: number; // milliseconds
}

// Its message is written for the visitor
export class ImportError extends Error {}

const CHESSCOM = 'https://api.chess.com/pub/player/';
const WANTED = 20;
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

async function getJson(url: string, user: string) {
  let res: Response;
  try {
    res = await fetch(url, { signal: AbortSignal.timeout(15000) });
  } catch {
    throw new ImportError("Couldn't reach Chess.com. Check your connection and try again.");
  }
  if (res.status === 404) throw new ImportError(`Chess.com has no player called "${user}". Check the spelling.`);
  if (res.status === 429) throw new ImportError('Chess.com is busy. Wait a minute and try again.');
  if (!res.ok) throw new ImportError(`Chess.com didn't answer properly (error ${res.status}). Try again later.`);
  try {
    return await res.json();
  } catch {
    throw new ImportError("Chess.com's answer was cut short. Try again.");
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

export async function latestChesscomGames(username: string): Promise<ImportedGame[]> {
  const user = username.trim().replace(/^@/, '');
  if (!user) throw new ImportError('Type a Chess.com username first.');

  const base = CHESSCOM + encodeURIComponent(user.toLowerCase());
  const { archives = [] }: { archives?: string[] } = await getJson(`${base}/games/archives`, user);
  const found: ImportedGame[] = [];
  for (const month of archives.slice(-MAX_MONTHS).reverse()) {
    // Only the "2026/12" at the end is used, so a reply can't send the visitor's browser anywhere else
    const date = month.match(/\d{4}\/\d{2}$/)?.[0];
    if (!date) continue;
    const { games = [] }: { games?: ChesscomGame[] } = await getJson(`${base}/games/${date}`, user);
    found.push(...fromChesscomMonth(games, user));
    if (found.length >= WANTED) break;
  }
  if (found.length === 0) throw new ImportError(`No recent standard games found for "${user}".`);
  return found.slice(0, WANTED);
}
