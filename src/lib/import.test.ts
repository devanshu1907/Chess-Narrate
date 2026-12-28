import { afterEach, expect, it, vi } from 'vitest';
import { report } from './events';
import { fromChesscomMonth, fromLichess, latestGames, type ChesscomGame, type LichessGame } from './import';

const game = (n: number, white: string, black: string, results: [string, string], rules = 'chess'): ChesscomGame => ({
  url: `game-${n}`,
  pgn: '1. e4 *',
  rules,
  time_class: 'blitz',
  end_time: n,
  white: { username: white, rating: 1500, result: results[0] },
  black: { username: black, rating: 1600, result: results[1] },
});

vi.mock('./events', () => ({ report: vi.fn() }));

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
  expect((await latestGames('chesscom', ' @Anna ')).map((g) => g.id)).toEqual(['game-2', 'game-1']);
});

it('explains an unknown name, an empty box, no games and no connection', async () => {
  const fetched = serve({ [`${API}/games/archives`]: { archives: [] } });
  await expect(latestGames('chesscom', 'nobody')).rejects.toThrow('no player called "nobody"');
  await expect(latestGames('chesscom', 'anna')).rejects.toThrow('No recent standard games');
  fetched.mockClear();
  await expect(latestGames('chesscom', '  ')).rejects.toThrow('username first');
  expect(fetched).not.toHaveBeenCalled();
  vi.stubGlobal('fetch', async () => { throw new TypeError('Failed to fetch'); });
  await expect(latestGames('chesscom', 'anna')).rejects.toThrow("Couldn't reach");
});

const lichess = (id: string, extra: Partial<LichessGame>): LichessGame => ({
  id,
  variant: 'standard',
  speed: 'blitz',
  status: 'resign',
  lastMoveAt: 1000,
  players: { white: { user: { name: 'Anna' }, rating: 1500 }, black: { user: { name: 'Ben' }, rating: 1600 } },
  moves: 'e4',
  pgn: '1. e4 *',
  ...extra,
});

it('reads Lichess games, without variants and aborted games', () => {
  const list = fromLichess([
    lichess('a', { winner: 'white' }),
    lichess('b', { winner: 'white', players: { white: { aiLevel: 3 }, black: { user: { name: 'Anna' } } } }),
    lichess('c', { status: 'draw', players: { white: { user: { name: 'Anna' } }, black: {} } }),
    lichess('d', { variant: 'chess960', winner: 'white' }),
    lichess('e', { status: 'aborted' }),
    lichess('f', { status: 'noStart', moves: '', winner: 'white' }),
  ], 'anna');
  expect(list.map((g) => [g.id, g.userColor, g.opponent, g.opponentRating, g.outcome])).toEqual([
    ['a', 'white', 'Ben', 1600, 'Won'],
    ['b', 'black', 'Computer level 3', undefined, 'Lost'],
    ['c', 'white', 'Anonymous', undefined, 'Draw'],
  ]);
});

it('asks Lichess once, one game per line, and names it in errors', async () => {
  const reply = vi.fn(async (_url: string) => new Response(`${JSON.stringify(lichess('a', {}))}\n${JSON.stringify(lichess('b', {}))}\n`));
  vi.stubGlobal('fetch', reply);
  expect((await latestGames('lichess', 'Anna')).map((g) => g.id)).toEqual(['a', 'b']);
  expect(reply).toHaveBeenCalledTimes(1);
  expect(reply.mock.calls[0][0]).toContain('https://lichess.org/api/games/user/Anna?');

  vi.stubGlobal('fetch', async () => new Response('{"id":"a"'));
  await expect(latestGames('lichess', 'Anna')).rejects.toThrow('cut short');
  serve({});
  await expect(latestGames('lichess', 'nobody')).rejects.toThrow('Lichess has no player called "nobody"');
});

it('counts a site that fails, but not a name that does not exist', async () => {
  vi.mocked(report).mockClear();
  serve({});
  await expect(latestGames('chesscom', 'anna')).rejects.toThrow();
  expect(report).not.toHaveBeenCalled();
  vi.stubGlobal('fetch', async () => new Response('', { status: 503 }));
  await expect(latestGames('chesscom', 'anna')).rejects.toThrow();
  expect(report).toHaveBeenCalledExactlyOnceWith('import');
});
