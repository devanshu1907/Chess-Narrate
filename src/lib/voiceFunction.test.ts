// The function in functions/voice.ts, with a real SQLite database (which D1 is) and a stand-in for Cloudflare's voices
import { DatabaseSync } from 'node:sqlite';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { onRequestGet } from '../../functions/voice';
import { sayable } from './sayable';
import { stamp } from './stamp';

const LINE = 'Knight takes f7. Checkmate!';
const lineNumber = (i: number) => `Knight takes ${'abcdefgh'[i % 8]}${1 + (Math.floor(i / 8) % 8)}. Checkmate!`;
const LETTERS = sayable(LINE).length;
const spoken = () => new Response('sound', { headers: { 'Content-Type': 'audio/mpeg' } });

let sqlite: DatabaseSync;
let work: Promise<unknown>[];
const run = vi.fn<Ai['run']>();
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
  vi.spyOn(console, 'error').mockImplementation(() => {});
  run.mockReset().mockImplementation(async () => spoken());
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

const ask = async (text = LINE, { env = {}, headers = {}, more = '' } = {}) => {
  const response = await onRequestGet({
    request: new Request(`https://x.com/voice?${new URLSearchParams({ who: 'caller', text })}${more}`, { headers }),
    env: { AI: { run }, VOICE_DB: db, ...env },
    waitUntil: (promise) => void work.push(promise),
  });
  await Promise.all(work);
  return response;
};
const used = () => sqlite.prepare('SELECT amount FROM daily_use').all().map(({ amount }) => amount);

it('says a line and counts its letters', async () => {
  const response = await ask();
  expect(response.status).toBe(200);
  expect(response.headers.get('Content-Type')).toBe('audio/mpeg');
  expect(await response.text()).toBe('sound');
  expect(used()).toEqual([LETTERS]);
  expect(run.mock.calls[0][1]).toEqual({ text: 'Knight takes Eff seven. Checkmate!', speaker: 'asteria' });
});

it('makes a line once, whatever is added to the address', async () => {
  await ask();
  expect((await ask(LINE, { more: '&x=1' })).status).toBe(200);
  expect(run).toHaveBeenCalledTimes(1);
  expect(used()).toEqual([LETTERS]);
});

it('never goes over the limit, even when everyone asks at once', async () => {
  const four = [0, 1, 2, 3].reduce((sum, i) => sum + sayable(lineNumber(i)).length, 0);
  const env = { VOICE_LETTERS_A_DAY: String(four + 5) };
  const answers = await Promise.all(Array.from({ length: 50 }, (_, i) => ask(lineNumber(i), { env })));
  expect(answers.filter(({ status }) => status === 200)).toHaveLength(4);
  expect(answers.filter(({ status }) => status === 429)).toHaveLength(46);
  expect(run).toHaveBeenCalledTimes(4);
  expect(used()).toEqual([four]);
});

it('stays inside what Cloudflare gives away', async () => {
  await ask();
  sqlite.prepare('UPDATE daily_use SET amount = 7000').run();
  expect((await ask(lineNumber(1))).status).toBe(429);
  expect(7 * 1363.64).toBeLessThan(10_000); // neurons, for 7000 letters
});

it('starts again the next day', async () => {
  vi.useFakeTimers({ now: new Date('2027-01-01T23:59:00Z'), toFake: ['Date'] });
  const env = { VOICE_LETTERS_A_DAY: String(LETTERS) };
  await ask(lineNumber(0), { env });
  expect((await ask(lineNumber(1), { env })).status).toBe(429);
  vi.setSystemTime(new Date('2027-01-02T00:00:00Z'));
  expect((await ask(lineNumber(1), { env })).status).toBe(200);
});

it.each([
  ['no voices', { AI: undefined }, 503],
  ['no database, so no limit', { VOICE_DB: undefined }, 503],
  ['a database that is down', { VOICE_DB: { prepare: () => { throw new Error('down'); } } }, 503],
  ['a limit of 0', { VOICE_LETTERS_A_DAY: '0' }, 429],
  ['a limit that is a typo', { VOICE_LETTERS_A_DAY: '7 thousand' }, 429],
])('asks for nothing with %s', async (_, env, status) => {
  expect((await ask(LINE, { env })).status).toBe(status);
  expect(run).not.toHaveBeenCalled();
});

it('only says our own lines, on our own site', async () => {
  expect((await ask('Buy my watches.')).status).toBe(400);
  expect((await ask(LINE, { headers: { 'Sec-Fetch-Site': 'cross-site' } })).status).toBe(403);
  expect(run).not.toHaveBeenCalled();
});

it('says a polished line only with our stamp for that speaker', async () => {
  const polished = 'Oh my, friends! Knight captures f7, checkmate!';
  const right = await stamp('secret', `caller ${polished}`);
  const env = { GEMINI_API_KEY: 'secret' };
  expect((await ask(polished, { more: `&stamp=${right}` })).status).toBe(400); // no key, so nothing can be stamped
  expect((await ask(polished, { env, more: `&stamp=${right}` })).status).toBe(200);
  const wrong = [await stamp('guess', `caller ${polished}`), await stamp('secret', `analyst ${polished}`), 'x', ''];
  for (const bad of wrong) expect((await ask(`${polished} `, { env, more: `&stamp=${bad}` })).status).toBe(400);
  expect((await ask('Buy my watches.', { env, more: `&stamp=${right}` })).status).toBe(400);
  expect(run).toHaveBeenCalledTimes(1);
});

it('gives the letters back after a refusal', async () => {
  run.mockResolvedValueOnce(Response.json({ errors: ['busy'] }, { status: 500 }));
  expect((await ask()).status).toBe(502);
  run.mockRejectedValueOnce(new Error('3040: Capacity temporarily exceeded, please try again.'));
  expect((await ask()).status).toBe(502);
  run.mockResolvedValueOnce(Response.json({ errors: ['busy'] })); // not a sound, whatever the status says
  expect((await ask()).status).toBe(502);
  expect(used()).toEqual([0]);
});

it('keeps them when the line may have been made', async () => {
  run.mockResolvedValueOnce(new Response(''));
  expect((await ask()).status).toBe(502);
  expect(used()).toEqual([LETTERS]);
});

it('stops waiting for a voice that hangs', async () => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
  run.mockReturnValueOnce(new Promise(() => {}));
  const answer = ask();
  await vi.waitFor(() => expect(run).toHaveBeenCalled());
  await vi.advanceTimersByTimeAsync(20_000);
  expect((await answer).status).toBe(502);
});

it('says the day is over when Cloudflare does', async () => {
  const words = 'You have used up your daily free allocation of 10,000 neurons.';
  run.mockRejectedValueOnce(new Error(`3036: ${words}`));
  expect((await ask()).status).toBe(429);
  run.mockResolvedValueOnce(Response.json({ errors: [{ message: words }] }, { status: 429 }));
  expect((await ask()).status).toBe(429);
});

it('says the lines of an English style, and only when asked for that style', async () => {
  const files: Record<string, string> = {
    '/styles/test.txt': 'name = Test\nlanguage = en\n[ask]\nPenalty to {Mover}!\n',
    '/styles/broken.txt': 'Penalty to White!',
  };
  const ASSETS = { fetch: async (url: string) => {
    const text = files[new URL(url).pathname];
    return new Response(text ?? 'Not found', { status: text ? 200 : 404, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
  } };
  const line = 'Penalty to White!';
  expect((await ask(line, { env: { ASSETS }, more: '&style=test' })).status).toBe(200);
  expect((await ask('Penalty to me!', { env: { ASSETS }, more: '&style=test' })).status).toBe(400);
  for (const more of ['', '&style=broken', '&style=missing', '&style=../voice']) {
    expect((await ask(line, { env: { ASSETS }, more })).status, more).toBe(400);
  }
  expect((await ask(line, { more: '&style=test' })).status).toBe(400);
  expect(run).toHaveBeenCalledTimes(1);
});

it('keeps half of the limit for the broadcasts', async () => {
  const left = async (more: string, env = {}) => (await ask('', { env, more: `&left${more}` })).json();
  const env = { VOICE_LETTERS_A_DAY: String(4 * LETTERS) };
  expect(await left('', env)).toEqual({ left: 4 * LETTERS });
  expect(await left('&for=radio', env)).toEqual({ left: 2 * LETTERS });
  const radio = { env, more: '&for=radio' };
  expect((await ask(lineNumber(8), radio)).status).toBe(200);
  expect((await ask(lineNumber(16), radio)).status).toBe(200);
  const [amount] = used() as number[];
  expect((await ask(lineNumber(24), radio)).status).toBe(429);
  expect(await left('&for=radio', env)).toEqual({ left: Math.max(0, 2 * LETTERS - amount) });
  expect((await ask(lineNumber(8), radio)).status).toBe(200); // it has this one already
  expect((await ask(lineNumber(24), { env })).status).toBe(200);
  expect(await left('', env)).toEqual({ left: 4 * LETTERS - (used() as number[])[0] });
  expect((await ask('', { env: { VOICE_DB: undefined }, more: '&left' })).status).toBe(503);
  expect(run).toHaveBeenCalledTimes(3);
});
