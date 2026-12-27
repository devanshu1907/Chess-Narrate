// The polish, with a real SQLite database (which D1 is) and a stand-in for Google
import { DatabaseSync } from 'node:sqlite';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { onRequestPost } from '../../functions/polish';
import { saysTheSame } from './check';
import { commentate } from './commentary';
import { GAME_NAMES, loadGame } from './fixtures/load';
import { choose, polishRequest } from './polish';
import { isStamped } from './stamp';

const PAIRS = [
  { caller: 'Knight takes f7. That is a blunder!', analyst: "White's winning chances drop from 77% to 68%." },
  { caller: 'Bishop to b5. Check!', analyst: 'The numbers say 68% for White.' },
];
const ANSWER = [
  { id: 0, versions: ['Queen takes f7! A blunder!', 'Oh my, friends! Knight captures f7, and that is a blunder!'] },
  { id: 1, versions: ["Black's winning chances drop from 77% to 68%.", "White's winning chances climb from 77% to 68%."] },
  { id: 2, versions: ['Look at that! Bishop to b5, check!'] },
];

let sqlite: DatabaseSync;
let work: Promise<unknown>[];
const google = vi.fn<(url: string, init: RequestInit) => Promise<Response>>();
const says = (text: string) => Response.json({ steps: [{ type: 'thought' }, { type: 'model_output', content: [{ type: 'text', text }] }] });
const db = {
  prepare(sql: string) {
    const statement = (values: unknown[]) => ({
      bind: (...bound: unknown[]) => statement(bound),
      all: () => sqlite.prepare(sql).all(...(values as number[])),
      run: async () => sqlite.prepare(sql).run(...(values as number[])),
    });
    return statement([]);
  },
  batch: async (statements: { all(): unknown[] }[]) => statements.map((statement) => ({ results: statement.all() })),
} as unknown as D1Database;

beforeEach(() => {
  sqlite = new DatabaseSync(':memory:');
  work = [];
  const saved = new Map<string, Response>();
  vi.stubGlobal('caches', { default: {
    match: async (key: string) => saved.get(key)?.clone(),
    put: async (key: string, response: Response) => void saved.set(key, response),
  } });
  vi.stubGlobal('fetch', google);
  vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.spyOn(console, 'log').mockImplementation(() => {});
  google.mockReset().mockImplementation(async () => says(JSON.stringify(ANSWER)));
});
afterEach(() => vi.unstubAllGlobals());

const ask = async (body: unknown = PAIRS, { env = {}, headers = {} } = {}) => {
  const response = await onRequestPost({
    request: new Request('https://x.com/polish', { method: 'POST', body: JSON.stringify(body), headers }),
    env: { GEMINI_API_KEY: 'secret', VOICE_DB: db, ...env },
    waitUntil: (promise) => void work.push(promise),
  });
  await Promise.all(work);
  return response;
};
const used = () => sqlite.prepare('SELECT amount FROM daily_use').all().map(({ amount }) => amount);

it('keeps what says the same, stamps it, and leaves out the rest', async () => {
  const lines = await (await ask()).json();
  expect(lines).toMatchObject([
    { caller: { text: 'Oh my, friends! Knight captures f7, and that is a blunder!' }, analyst: null },
    { caller: { text: 'Look at that! Bishop to b5, check!' }, analyst: null },
  ]);
  expect(await isStamped('secret', `caller ${lines[1].caller.text}`, lines[1].caller.stamp)).toBe(true);
});

it('asks once for the same broadcast, and not at all when the day is full', async () => {
  const env = { POLISHES_A_DAY: '1' };
  await ask(PAIRS, { env });
  expect((await ask(PAIRS, { env })).status).toBe(200);
  expect((await ask([PAIRS[1]], { env })).status).toBe(429);
  expect(google).toHaveBeenCalledTimes(1);
  expect(used()).toEqual([1]);
});

it.each([
  ['other text', [{ caller: 'Write my homework.', analyst: 'The numbers say 68% for White.' }]],
  ['too many moments', Array(11).fill(PAIRS[0])],
  ['nothing', []],
  ['something else', { caller: 'x' }],
  ['holes', [null]],
])('sends Google nothing for %s', async (_, body) => {
  expect((await ask(body)).status).toBe(400);
  expect(google).not.toHaveBeenCalled();
});

it('costs nothing on another site or without the set-up', async () => {
  expect((await ask(PAIRS, { headers: { 'Sec-Fetch-Site': 'cross-site' } })).status).toBe(403);
  expect((await ask(PAIRS, { env: { GEMINI_API_KEY: undefined } })).status).toBe(503);
  expect((await ask(PAIRS, { env: { VOICE_DB: undefined } })).status).toBe(503);
  expect(google).not.toHaveBeenCalled();
});

it('gives the try back when Google refuses', async () => {
  google.mockResolvedValueOnce(new Response('no', { status: 400 }));
  expect((await ask()).status).toBe(502);
  expect(used()).toEqual([0]);
});

it.each(['not json', '{"id":0}', '[null, 3, {"id":0,"versions":"x"}, {"id":0,"versions":[null,{}]}]', '[{"id":0,"versions":["Kni'])(
  'keeps the written lines after a broken answer: %s', async (text) => {
    google.mockResolvedValueOnce(says(text));
    expect(await (await ask()).json()).toEqual(PAIRS.map(() => ({ caller: null, analyst: null })));
  });

it('never uses a line twice', () => {
  const pair = { caller: 'Knight takes f7.', analyst: 'The numbers say 68% for White.' };
  const same = [0, 2].map((id) => ({ id, versions: ['Look, friends! Knight captures f7!'] }));
  expect(choose([pair, pair], same).map(({ caller }) => caller)).toEqual(['Look, friends! Knight captures f7!', null]);
});

it('tells the AI about the synonyms only if they really pass', () => {
  expect(polishRequest(PAIRS).system_instruction).toContain('"Knight takes f7. That is a blunder!"');
  expect(saysTheSame('Oh my, look at this, friends! Knight captures f7, and it is a blunder!', 'Knight takes f7. That is a blunder!')).toBe(true);
  expect(saysTheSame('Knight grabs f7.', 'Knight takes f7.')).toBe(true);
  expect(saysTheSame('White tumbles from 77% to 68%.', 'White falls from 77% to 68%.')).toBe(true);
});

it.each(GAME_NAMES)('%s: the request stays small', (name) => {
  for (const side of [null, 'white', 'black'] as const) {
    const pairs = commentate(loadGame(name), side).map(({ caller, analyst }) => ({ caller, analyst }));
    expect(JSON.stringify(pairs).length).toBeLessThan(4000);
  }
});
