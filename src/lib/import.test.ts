import { afterEach, expect, it, vi } from 'vitest';
import { fromChesscomMonth, latestChesscomGames, type ChesscomGame } from './import';

const game = (n: number, white: string, black: string, results: [string, string], rules = 'chess'): ChesscomGame => ({
  url: `game-${n}`,
  pgn: '1. e4 *',
  rules,
  time_class: 'blitz',
  end_time: n,
  white: { username: white, rating: 1500, result: results[0] },
  black: { username: black, rating: 1600, result: results[1] },
});

// Answers each address in turn from a list, and anything else with a 404
const serve = (replies: Record<string, unknown>) => {
  const fetched = vi.fn(async (url: string) =>
    url in replies ? Response.json(replies[url]) : Response.json({}, { status: 404 }));
  vi.stubGlobal('fetch', fetched);
  return fetched;
};
afterEach(() => vi.unstubAllGlobals());

const API = 'https://api.chess.com/pub/player/anna';

it("tells the player's side of each game, newest first, without variants", () => {
  const list = fromChesscomMonth([
    game(1, 'Anna', 'Ben', ['win', 'resigned']),
    game(2, 'Ben', 'Anna', ['win', 'timeout']),
    game(3, 'Anna', 'Ben', ['win', 'resigned'], 'chess960'),
    game(4, 'Ben', 'Anna', ['stalemate', 'stalemate']),
  ], 'anna');
  expect(list.map((g) => [g.id, g.userColor, g.opponent, g.opponentRating, g.outcome])).toEqual([
    ['game-4', 'black', 'Ben', 1500, 'Draw'],
    ['game-2', 'black', 'Ben', 1500, 'Lost'],
    ['game-1', 'white', 'Ben', 1600, 'Won'],
  ]);
});

it('goes back a month when the newest one is short', async () => {
  serve({
    [`${API}/games/archives`]: { archives: [`${API}/games/2026/11`, `${API}/games/2026/12`] },
    [`${API}/games/2026/11`]: { games: [game(1, 'Anna', 'Ben', ['win', 'resigned'])] },
    [`${API}/games/2026/12`]: { games: [game(2, 'Anna', 'Ben', ['win', 'resigned'])] },
  });
  expect((await latestChesscomGames(' @Anna ')).map((g) => g.id)).toEqual(['game-2', 'game-1']);
});

it('explains an unknown name, an empty box, no games and no connection', async () => {
  const fetched = serve({ [`${API}/games/archives`]: { archives: [] } });
  await expect(latestChesscomGames('nobody')).rejects.toThrow('no player called "nobody"');
  await expect(latestChesscomGames('anna')).rejects.toThrow('No recent standard games');
  fetched.mockClear();
  await expect(latestChesscomGames('  ')).rejects.toThrow('username first');
  expect(fetched).not.toHaveBeenCalled();
  vi.stubGlobal('fetch', async () => { throw new TypeError('Failed to fetch'); });
  await expect(latestChesscomGames('anna')).rejects.toThrow("Couldn't reach");
});
