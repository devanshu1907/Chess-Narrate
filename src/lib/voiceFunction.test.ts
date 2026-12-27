// The function in functions/voice.ts, with a real SQLite database (which D1 is) and a stand-in for Google
import { DatabaseSync } from 'node:sqlite';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { onRequestGet } from '../../functions/voice';
import { stamp } from './stamp';

const LINE = 'Knight takes f7. Checkmate!';
const lineNumber = (i: number) => `Knight takes ${'abcdefgh'[i % 8]}${1 + (Math.floor(i / 8) % 8)}. Checkmate!`;
const BOOKED = 10; // seconds, for a line this short

function wav(seconds: number) {
  const file = Buffer.alloc(44 + seconds * 48_000);
  file.writeUInt32LE(48_000, 28);
  return file;
}
const spoken = (seconds: number) =>
  Response.json({ steps: [{ type: 'model_output', content: [{ type: 'audio', data: wav(seconds).toString('base64') }] }] });

let sqlite: DatabaseSync;
let work: Promise<unknown>[];
const google = vi.fn<(url: string, init: RequestInit) => Promise<Response>>();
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
  google.mockReset().mockImplementation(async () => spoken(3));
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

const ask = async (text = LINE, { env = {}, headers = {}, more = '' } = {}) => {
  const response = await onRequestGet({
    request: new Request(`https://x.com/voice?${new URLSearchParams({ who: 'caller', text })}${more}`, { headers }),
    env: { GEMINI_API_KEY: 'secret', VOICE_DB: db, ...env },
    waitUntil: (promise) => void work.push(promise),
  });
  await Promise.all(work);
  return response;
};
const used = () => sqlite.prepare('SELECT amount FROM daily_use').all().map(({ amount }) => amount);

it('says a line and counts how long it really was', async () => {
  const response = await ask();
  expect(response.status).toBe(200);
  expect(response.headers.get('Content-Type')).toBe('audio/wav');
  expect((await response.arrayBuffer()).byteLength).toBe(wav(3).length);
  expect(used()).toEqual([3]);
  const [url, { headers, body }] = google.mock.calls[0];
  expect(url).not.toContain('secret');
  expect(headers).toMatchObject({ 'x-goog-api-key': 'secret' });
  expect(JSON.parse(body as string)).toMatchObject({ store: false, generation_config: { max_output_tokens: BOOKED * 25 } });
});

it('pays for a line once, whatever is added to the address', async () => {
  await ask();
  expect((await ask(LINE, { more: '&x=1' })).status).toBe(200);
  expect(google).toHaveBeenCalledTimes(1);
  expect(used()).toEqual([3]);
});

it('never goes over the limit, even when everyone asks at once', async () => {
  const env = { VOICE_SECONDS_A_DAY: '45' };
  const answers = await Promise.all(Array.from({ length: 50 }, (_, i) => ask(lineNumber(i), { env })));
  // Four lines of 10 seconds fit into 45 until the first ones are corrected
  expect(answers.filter(({ status }) => status === 200)).toHaveLength(google.mock.calls.length);
  expect(answers.some(({ status }) => status === 429)).toBe(true);
  expect(used()[0]).toBeLessThanOrEqual(45);

  for (let i = 0; i < 40; i++) await ask(lineNumber(i), { env });
  const calls = google.mock.calls.length;
  expect(calls * 3).toBeLessThanOrEqual(45);
  expect((await ask(lineNumber(60), { env })).status).toBe(429);
  expect(google).toHaveBeenCalledTimes(calls);
});

it('starts again the next day', async () => {
  vi.useFakeTimers({ now: new Date('2027-01-01T23:59:00Z'), toFake: ['Date'] });
  const env = { VOICE_SECONDS_A_DAY: '10' };
  await ask(lineNumber(0), { env });
  expect((await ask(lineNumber(1), { env })).status).toBe(429);
  vi.setSystemTime(new Date('2027-01-02T00:00:00Z'));
  expect((await ask(lineNumber(1), { env })).status).toBe(200);
});

it.each([
  ['no key', { GEMINI_API_KEY: undefined }, 503],
  ['no database, so no limit', { VOICE_DB: undefined }, 503],
  ['a database that is down', { VOICE_DB: { prepare: () => { throw new Error('down'); } } }, 503],
  ['a limit of 0', { VOICE_SECONDS_A_DAY: '0' }, 429],
  ['a limit that is a typo', { VOICE_SECONDS_A_DAY: '20 min' }, 429],
])('costs nothing with %s', async (_, env, status) => {
  expect((await ask(LINE, { env })).status).toBe(status);
  expect(google).not.toHaveBeenCalled();
});

it('only says our own lines, on our own site', async () => {
  expect((await ask('Buy my watches.')).status).toBe(400);
  expect((await ask(LINE, { headers: { 'Sec-Fetch-Site': 'cross-site' } })).status).toBe(403);
  expect(google).not.toHaveBeenCalled();
});

it('says a polished line only with our stamp for that speaker', async () => {
  const polished = 'Oh my, friends! Knight captures f7, checkmate!';
  const right = await stamp('secret', `caller ${polished}`);
  expect((await ask(polished, { more: `&stamp=${right}` })).status).toBe(200);
  const wrong = [await stamp('guess', `caller ${polished}`), await stamp('secret', `analyst ${polished}`), 'x', ''];
  for (const bad of wrong) expect((await ask(`${polished} `, { more: `&stamp=${bad}` })).status).toBe(400);
  expect((await ask('Buy my watches.', { more: `&stamp=${right}` })).status).toBe(400);
  expect(google).toHaveBeenCalledTimes(1);
});

it('gives the seconds back when Google refuses, but not when it might charge', async () => {
  google.mockResolvedValueOnce(new Response('no', { status: 500 }));
  expect((await ask()).status).toBe(502);
  expect(used()).toEqual([0]);
  google.mockRejectedValueOnce(new Error('too slow'));
  expect((await ask()).status).toBe(502);
  expect(used()).toEqual([BOOKED]);
});
