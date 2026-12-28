// The function in functions/record.ts, with a real SQLite database, which D1 is
import { DatabaseSync } from 'node:sqlite';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { onRequestDelete, onRequestGet, onRequestPost } from '../../functions/record';
import { loadGame } from './fixtures/load';
import { isRecording, MOST_SOUND, stepAt, toBase64, toBlob, toggleArrow, type Recording, type Step } from './recording';
import { packGame } from './share';

const sample = loadGame('sample');
const RECORDING: Recording = {
  game: packGame(sample.startFen, sample.moves, { white: { name: 'Åsa & Co' }, black: { name: '名人' } }, 'white'),
  side: 'white', steps: [[0, 0, ''], [900, 1, ''], [1500, 1, 'e2e4 g1f3']], length: 2000, type: 'audio/webm;codecs=opus', sound: 'c291bmQ=',
};

let sqlite: DatabaseSync;
const db = {
  prepare(sql: string) {
    const statement = (values: unknown[]) => ({
      bind: (...bound: unknown[]) => statement(bound),
      all: () => sqlite.prepare(sql).all(...(values as number[])),
    });
    return statement([]);
  },
  batch: async (statements: { all(): unknown[] }[]) => statements.map((statement) => ({ results: statement.all() })),
} as unknown as D1Database;

beforeEach(() => {
  sqlite = new DatabaseSync(':memory:');
  vi.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => vi.useRealTimers());

const post = (recording: unknown = RECORDING, { env = {}, origin = 'https://x.com' } = {}) => {
  const body = JSON.stringify(recording);
  return onRequestPost({
    request: new Request('https://x.com/record', { method: 'POST', body, headers: { Origin: origin, 'Content-Length': String(body.length) } }),
    env: { VOICE_DB: db, ...env },
  });
};
const ask = (id: string) => onRequestGet({ request: new Request(`https://x.com/record?id=${id}`), env: { VOICE_DB: db } });
const remove = (id: string, key: string) =>
  onRequestDelete({ request: new Request(`https://x.com/record?id=${id}`, { method: 'DELETE', headers: { 'X-Delete-Key': key } }), env: { VOICE_DB: db } });

it('gives back what was saved', async () => {
  const saved = await post();
  expect(saved.status).toBe(201);
  const { id } = await saved.json();
  const response = await ask(id);
  expect(response.headers.get('Cache-Control')).toBe('no-store');
  expect(await response.json()).toEqual(RECORDING);
});

it('keeps the longest sound in pieces that fit in a row, and removes them all', async () => {
  const sound = 'ABCDEFGH'.repeat(MOST_SOUND / 8);
  const { id, key } = await (await post({ ...RECORDING, sound })).json();
  const sizes = sqlite.prepare('SELECT LENGTH(sound) AS n FROM recording_sounds').all().map(({ n }) => Number(n));
  expect(sizes).toHaveLength(3);
  expect(Math.max(...sizes)).toBeLessThan(2_000_000);
  expect((await (await ask(id)).json()).sound === sound).toBe(true);
  await remove(id, key);
  expect(sqlite.prepare('SELECT * FROM recording_sounds').all()).toEqual([]);
});

it('says no to anything else', async () => {
  const wrong: Record<string, unknown>[] = [
    { game: 'x' }, { game: 'm=<b>' }, { side: 'red' }, { steps: [] }, { steps: [[5, 0, ''], [1, 0, '']] }, { steps: [[0, 0, 'z9e4']] },
    { steps: [[0, -1, '']] }, { length: 1e9 }, { type: 'text/html' }, { sound: '<script>' }, { sound: 'A'.repeat(MOST_SOUND + 1) },
  ];
  for (const part of wrong) expect((await post({ ...RECORDING, ...part })).status, JSON.stringify(part).slice(0, 60)).toBe(400);
  expect((await post(null)).status).toBe(400);
  expect((await post({ ...RECORDING, sound: 'A'.repeat(MOST_SOUND + 300_000) })).status).toBe(413);
  expect((await post(RECORDING, { origin: 'https://evil.com' })).status).toBe(403);
  expect((await post(RECORDING, { env: { VOICE_DB: undefined } })).status).toBe(503);
  expect((await ask('nope')).status).toBe(400);
  expect((await ask('A'.repeat(16))).status).toBe(404);
});

it('is deleted only by whoever has the key', async () => {
  const { id, key } = await (await post()).json();
  expect((await remove(id, 'guess')).status).toBe(404);
  expect((await ask(id)).status).toBe(200);
  expect(JSON.stringify(sqlite.prepare('SELECT * FROM recordings').all())).not.toContain(key);
  expect((await remove(id, key)).status).toBe(200);
  expect((await ask(id)).status).toBe(404);
});

it('has a limit for each day, and can be turned off', async () => {
  const env = { RECORDINGS_A_DAY: '2' };
  const answers = await Promise.all([1, 2, 3, 4].map(() => post(RECORDING, { env })));
  expect(answers.map(({ status }) => status).sort()).toEqual([201, 201, 429, 429]);
  expect((await post(RECORDING, { env: { RECORDINGS_A_DAY: '0' } })).status).toBe(503);
});

it('stops when the database is nearly full', async () => {
  await post();
  sqlite.prepare('UPDATE recordings SET size = 400000000').run();
  expect((await post()).status).toBe(507);
  expect(sqlite.prepare('SELECT COUNT(*) AS n FROM recording_sounds').get()).toEqual({ n: 1 }); // nothing left behind
});

it('forgets a recording after 90 days', async () => {
  vi.useFakeTimers({ now: new Date('2027-01-01'), toFake: ['Date'] });
  const { id } = await (await post()).json();
  vi.setSystemTime(new Date('2027-03-31'));
  expect((await ask(id)).status).toBe(200);
  vi.setSystemTime(new Date('2027-04-02'));
  expect((await ask(id)).status).toBe(404);
  await post();
  expect(sqlite.prepare('SELECT COUNT(*) AS n FROM recordings').get()).toEqual({ n: 1 });
});

it('shows what was on the board at each moment', () => {
  const steps: Step[] = [[0, 0, ''], [900, 1, ''], [900, 2, ''], [1500, 3, '']];
  expect([0, 899, 900, 1499, 1500, 9999].map((time) => stepAt(steps, time)[1])).toEqual([0, 0, 2, 2, 3, 3]);
});

it('draws an arrow and takes it away', () => {
  expect(toggleArrow('', 'e2e4')).toBe('e2e4');
  expect(toggleArrow('e2e4', 'g1f3')).toBe('e2e4 g1f3');
  expect(toggleArrow('e2e4 g1f3', 'e2e4')).toBe('g1f3');
});

it('keeps every byte of the sound', async () => {
  const bytes = Uint8Array.from({ length: 100_000 }, (_, i) => (i * 31) % 256);
  const sound = await toBase64(new Blob([bytes]));
  expect(isRecording({ ...RECORDING, sound })).toBe(true);
  expect(new Uint8Array(await toBlob({ sound, type: 'audio/mp4' }).arrayBuffer())).toEqual(bytes);
});
