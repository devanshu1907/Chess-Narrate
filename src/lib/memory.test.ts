import { beforeEach, describe, expect, it, vi } from 'vitest';
import { MEMORY } from '../data/memoryLines';
import { LONGEST_LINE } from './check';
import { commentate } from './commentary';
import { GAME_NAMES, loadGame } from './fixtures/load';
import { forgetGames, recall, packHistory, remember, restoreHistory, summarise, type Memories, type PlayedGame, type Summary } from './memory';
import type { Side } from './pgn';
import { isLineOf, isOurLine } from './spokenLines';
import { CLASSIC } from './style';
import { STYLES } from './styleList';

const NOW = new Date(2026, 11, 28, 12).getTime();
const DAY = 86_400_000;
const played = (id: string, daysAgo: number, userColor: Side = 'black', player = 'lichess:anna'): PlayedGame =>
  ({ id, player, userColor, opponent: 'Ben', outcome: 'Lost', endedAt: NOW - daysAgo * DAY });
const summary = (id: string, daysAgo: number, rest: Partial<Summary> = {}): Summary =>
  ({ id, player: 'lichess:anna', side: 'black', outcome: 'Lost', endedAt: NOW - daysAgo * DAY, opponent: 'Ben', lowest: 20, highest: 60, link: '/g/?m=a', hanging: [], shortOfTime: false, ...rest });

let stored: Record<string, string>;
beforeEach(() => {
  stored = {};
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => stored[key] ?? null,
    setItem: (key: string, value: string) => { stored[key] = value; },
  });
});
const saved = (): Summary[] => JSON.parse(stored['chess-memory'] ?? '[]');
const topics = ({ recollections }: Memories) => recollections.map(({ topic }) => topic);

// A game from the fixtures in which this side leaves a piece to be taken
const slips = GAME_NAMES.flatMap((name) => (['white', 'black'] as const).map((side) => ({ name, side })))
  .find(({ name, side }) => summarise(loadGame(name), played('x', 0, side)).hanging.length)!;
const game = loadGame(slips.name);
const now = played('now', 0, slips.side);
const [slip] = summarise(game, now).hanging;
const analystLines = (memories: Memories, side: Side | null = null) => commentate(game, side, CLASSIC, memories).map(({ analyst }) => analyst);

describe('remembering', () => {
  it('keeps one summary per game, and the family of its opening', () => {
    remember(summarise(game, now));
    remember(summarise(game, now, 'Italian Game: Two Knights Defense'));
    expect(saved()).toHaveLength(1);
    expect(saved()[0]).toMatchObject({ id: 'now', opening: 'Italian Game', outcome: 'Lost' });
  });

  it('drops the games played longest ago past the limit', () => {
    for (let i = 0; i < 205; i++) remember(summary(`g${i}`, i));
    expect(saved()).toHaveLength(200);
    expect(saved().at(-1)!.id).toBe('g0');
    expect(saved().some(({ id }) => id === 'g204')).toBe(false);
  });

  it('forgets one player only', () => {
    remember(summary('a', 1));
    remember(summary('b', 1, { player: 'chesscom:anna' }));
    forgetGames('lichess:anna');
    expect(saved().map(({ id }) => id)).toEqual(['b']);
  });

  it.each(['not json', '{}', '[null, 3, {"id": "a"}]', JSON.stringify([{ ...summary('a', 1), hanging: [{ piece: 'n', square: 'z9' }] }])])(
    'ignores %s in the storage', (text) => {
      stored['chess-memory'] = text;
      expect(recall(game, now, undefined, NOW).recollections).toEqual([]);
    });
});

describe('taking the history to another browser', () => {
  const moveToNewBrowser = (player = 'lichess:anna') => {
    const file = packHistory(player);
    stored = {};
    return file;
  };

  it('brings back every game, and the player who was on screen', () => {
    remember(summary('a', 3));
    remember(summary('b', 2, { opponentRating: 1500, opening: 'Italian Game', hanging: [slip] }));
    remember(summary('c', 1, { player: 'chesscom:anna' }));
    const before = saved();
    const file = moveToNewBrowser();
    expect(restoreHistory(file)).toEqual({ added: 3, known: 0, dropped: 0, player: 'lichess:anna' });
    expect(saved()).toEqual(before);
  });

  it('adds to what is there, and never counts a game twice', () => {
    remember(summary('a', 3));
    remember(summary('b', 2));
    const file = moveToNewBrowser();
    remember(summary('b', 2, { opponent: 'Cleo' }));
    remember(summary('c', 1));
    expect(restoreHistory(file)).toMatchObject({ added: 1, known: 1 });
    expect(restoreHistory(file)).toMatchObject({ added: 0, known: 2 });
    expect(saved().map(({ id, opponent }) => [id, opponent])).toEqual([['a', 'Ben'], ['b', 'Cleo'], ['c', 'Ben']]);

    const { games, ...rest } = JSON.parse(file);
    stored = {};
    expect(restoreHistory(JSON.stringify({ ...rest, games: [...games, ...games] }))).toMatchObject({ added: 2 });
  });

  it('keeps the latest games when there are too many, and says how many were dropped', () => {
    for (let i = 0; i < 200; i++) remember(summary(`old${i}`, 100 + i));
    const file = moveToNewBrowser();
    for (let i = 0; i < 50; i++) remember(summary(`new${i}`, i));
    expect(restoreHistory(file)).toMatchObject({ added: 150, dropped: 50 });
    expect(saved()).toHaveLength(200);
    expect(saved().at(-1)!.id).toBe('new0');
  });

  it.each(['', 'null', '[]', '{"games": []}', '{"app": "chess-narrate-history"}', '{"app": "chess-narrate-history", "games": [null, {"id": "a"}]}'])(
    'refuses %s and changes nothing', (text) => {
      remember(summary('a', 1));
      expect(restoreHistory(text)).toEqual({ problem: 'notHistory' });
      expect(saved()).toHaveLength(1);
    });

  it('says so when the browser stores nothing', () => {
    remember(summary('a', 1));
    const file = moveToNewBrowser();
    vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => { throw new Error('full'); } });
    expect(restoreHistory(file)).toEqual({ problem: 'notSaved' });
  });
});

describe('recalling', () => {
  const same = { hanging: [slip] };

  it('says nothing about a first game, and nothing about this one', () => {
    remember(summarise(game, now));
    expect(recall(game, now, undefined, NOW).recollections).toEqual([]);
  });

  it('counts the same piece on the same square this month', () => {
    remember(summary('a', 1, same));
    remember(summary('b', 2, same));
    const memories = recall(game, now, undefined, NOW);
    expect(memories.recollections[0]).toMatchObject({ topic: 'sameSquareMonth', count: 3, hanging: slip });
    const said = analystLines(memories);
    expect(said.filter((line) => /third game this month/.test(line) && line.includes(slip.square))).toHaveLength(1);
  });

  it('does not say "this month" about an older game, or when the month is over', () => {
    remember(summary('a', 40, same));
    expect(topics(recall(game, now, undefined, NOW))).not.toContain('sameSquareMonth');
    expect(topics(recall(game, now, undefined, NOW))).toContain('sameSquare');
    remember(summary('b', 1, same));
    expect(topics(recall(game, now, undefined, NOW + 30 * DAY))).not.toContain('sameSquareMonth');
  });

  it('leaves out other players and games played later', () => {
    remember(summary('a', 1, { ...same, player: 'chesscom:anna' }));
    remember(summary('b', -1, same));
    expect(recall(game, now, undefined, NOW).recollections).toEqual([]);
  });

  it('knows how an opening went with the same colour', () => {
    const opening = 'Italian Game';
    remember(summary('a', 1, { opening, side: slips.side, outcome: 'Won' }));
    remember(summary('b', 2, { opening, side: slips.side }));
    remember(summary('c', 3, { opening, side: slips.side === 'white' ? 'black' : 'white', outcome: 'Won' }));
    const { recollections } = recall(game, now, 'Italian Game: Evans Gambit', NOW);
    expect(recollections).toContainEqual({ topic: 'opening', games: 2, wins: 1 });
    expect(recollections).toContainEqual({ topic: 'record', games: 3, wins: 2 });
  });

  it('notices time trouble in two games', () => {
    const quick = { ...game, startClock: 300, moves: game.moves.map((move) => ({ ...move, clock: 5 })) };
    expect(summarise(quick, now).shortOfTime).toBe(true);
    expect(summarise(game, now).shortOfTime).toBe(false);
    remember(summary('a', 1, { shortOfTime: true }));
    expect(topics(recall(quick, now, undefined, NOW))).toContain('time');
    expect(topics(recall(game, now, undefined, NOW))).not.toContain('time');
  });
});

describe('telling', () => {
  // Five games with nothing in common, then any other game
  it.each(GAME_NAMES.flatMap((name) => (['white', 'black'] as const).map((side) => [name, side] as const)))(
    '%s as %s: mentions an earlier game after five', (name, side) => {
      for (let i = 1; i <= 5; i++) remember(summary(`g${i}`, i, { outcome: i < 3 ? 'Won' : 'Lost' }));
      const next = loadGame(name);
      const memories = recall(next, played('now', 0, side), undefined, NOW);
      const plain = commentate(next, side);
      const said = commentate(next, side, CLASSIC, memories);
      const changed = said.filter(({ analyst }, i) => analyst !== plain[i].analyst && /5 (earlier games|of our earlier games)/.test(analyst));
      expect(changed).toHaveLength(1);
      expect(changed[0].analyst).toMatch(/\b2\b/);
      expect(said.map(({ index }) => index)).toEqual(plain.map(({ index }) => index));
    });

  it('brings up two memories at most, and says "we" only for that player', () => {
    for (let i = 1; i <= 5; i++) remember(summary(`g${i}`, i, { hanging: [slip], opening: 'Italian Game', side: slips.side }));
    const memories = recall(game, now, 'Italian Game', NOW);
    const isMemory = (line: string) => /\bgames?\b.*(we|this month|recent|where|with)|earlier games/i.test(line) && /sixth|5/.test(line);
    expect(analystLines(memories).filter(isMemory).length).toBeLessThanOrEqual(2);
    const other = slips.side === 'white' ? 'black' : 'white';
    const ofOurs = (side: Side) => analystLines(memories, side).filter((line) => /sixth game/.test(line)).join();
    expect(ofOurs(slips.side)).toMatch(/\b(we|us|ours)\b/i);
    expect(ofOurs(other)).not.toMatch(/\b(we leave|ours|us)\b/i);
  });

  it('skips a count it has no word for', () => {
    for (let i = 1; i <= 12; i++) remember(summary(`g${i}`, 40 + i, { hanging: [slip] }));
    expect(() => commentate(game, null, CLASSIC, recall(game, now, undefined, NOW))).not.toThrow();
  });
});

describe('the lines', () => {
  const BLANKS: Record<string, string[]> = {
    sameSquareMonth: ['hung', 'place', 'ordinal'], sameSquare: ['hung', 'place', 'ordinal'], samePiece: ['hung', 'ordinal'],
    time: ['ordinal'], opening: ['games', 'wins'], record: ['games', 'wins'],
  };
  const SETS = [...Object.entries(MEMORY), ...STYLES.map(({ id, memory }) => [id, memory] as const)];

  it.each(SETS)('%s: have every blank of their topic, and no others', (_, lines) => {
    for (const [topic, list] of Object.entries(lines)) {
      for (const line of list) {
        const blanks = [...line.matchAll(/\{(\w+)\}/g)].map(([, blank]) => blank.toLowerCase());
        expect(blanks, line).toEqual(expect.arrayContaining(BLANKS[topic]));
        expect([...BLANKS[topic], 'me'], line).toEqual(expect.arrayContaining(blanks));
        expect(line.replace(/\{\w+\}/g, '')).not.toMatch(/[\d{}]/);
      }
    }
  });

  it('are known to the voices', () => {
    const fill = (line: string) => Object.entries({ me: 'White', hung: 'a knight', Hung: 'A knight', Me: 'White', place: 'f6', ordinal: 'seventh', games: '120', wins: '0' })
      .reduce((text, [blank, value]) => text.replaceAll(`{${blank}}`, value), line);
    for (const line of Object.values(MEMORY).flatMap((lines) => Object.values(lines).flat()).map(fill)) {
      expect(isOurLine(line), line).toBe(true);
      expect(line.length).toBeLessThan(LONGEST_LINE);
    }
    for (const style of STYLES.filter(({ language }) => language === 'en')) {
      for (const line of Object.values(style.memory).flat().map(fill)) expect(isLineOf(style, line), line).toBe(true);
    }
    expect(isOurLine('We won 2 of the many earlier games we saw with it.')).toBe(false);
  });
});
