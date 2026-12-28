// Keeps the recordings people make over a game, see src/lib/recording.ts. POST saves one, GET /record?id=... returns it,
// and DELETE removes it for whoever has its key. Nobody can list them: only the link leads to one.
//
// It uses the same D1 database as the voices, bound as VOICE_DB. Without it nothing can be shared.
import { book, limitFrom, today } from '../src/lib/dailyLimit';
import { DAYS_KEPT, isRecording, MOST_SOUND } from '../src/lib/recording';

interface Env {
  VOICE_DB?: D1Database;
  RECORDINGS_A_DAY?: string;
}
interface Context {
  request: Request;
  env: Env;
}

const RECORDINGS_A_DAY = 40; // for all visitors together. 0 turns sharing off.
const MOST_STORED = 400_000_000; // characters. The free database holds 500 MB, and the voices need a little.
const DAY = 86_400_000;
const PART = 1_500_000; // characters. A row can't pass 2 MB, so a sound takes up to three.

const TABLES = [
  `CREATE TABLE IF NOT EXISTS recordings
    (id TEXT PRIMARY KEY, made INTEGER NOT NULL, size INTEGER NOT NULL, key TEXT NOT NULL, about TEXT NOT NULL)`,
  'CREATE TABLE IF NOT EXISTS recording_sounds (id TEXT, part INTEGER, sound TEXT NOT NULL, PRIMARY KEY (id, part))',
];
const TOO_OLD = 'DELETE FROM recordings WHERE made < ?1';
const LEFT_OVER = 'DELETE FROM recording_sounds WHERE id NOT IN (SELECT id FROM recordings)';

// All of it or nothing: a batch is one transaction. Returns the rows of each statement after the tables.
const run = async (db: D1Database, statements: D1Statement[]) =>
  (await db.batch([...TABLES.map((sql) => db.prepare(sql)), ...statements])).slice(TABLES.length).map(({ results }) => results);

const answer = (status: number, body: unknown) => new Response(JSON.stringify(body), {
  status,
  headers: {
    'Content-Type': 'application/json', 'X-Content-Type-Options': 'nosniff',
    'Cache-Control': 'no-store', // so a deleted one is gone
    'X-Robots-Tag': 'noindex', 'Cross-Origin-Resource-Policy': 'same-origin',
  },
});
const no = (status: number, error: string) => answer(status, { error });

const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_'; // 64, so every byte is fair
const secret = (length: number) => Array.from(crypto.getRandomValues(new Uint8Array(length)), (byte) => LETTERS[byte % 64]).join('');
const hash = async (text: string) =>
  Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))), (byte) => byte.toString(16).padStart(2, '0')).join('');

const idOf = (request: Request) => new URL(request.url).searchParams.get('id')?.match(/^[\w-]{16}$/)?.[0];

export async function onRequestPost({ request, env: { VOICE_DB: db, RECORDINGS_A_DAY: setting } }: Context) {
  if (!db) return no(503, 'Recordings are not set up');
  // Not for other sites. A script can lie about this, but the limits hold for it too.
  if (request.headers.get('Origin') !== new URL(request.url).origin) return no(403, 'Only for this site');
  if (!(Number(request.headers.get('Content-Length')) <= MOST_SOUND + 200_000)) return no(413, 'Too long');

  const recording: unknown = await request.json().catch(() => null);
  if (!isRecording(recording)) return no(400, 'Not a recording');

  const limit = limitFrom(setting, RECORDINGS_A_DAY);
  if (!limit) return no(503, 'Recordings are turned off');

  const { game, side, steps, length, type, sound } = recording;
  const about = JSON.stringify({ game, side, steps, length, type });
  const id = secret(16);
  const key = secret(32);
  try {
    if (!(await book(db, 'recordings', today(), 1, limit))) return no(429, 'That was all for today');
    const parts = sound.match(new RegExp(`.{1,${PART}}`, 'g'))!;
    const [, , saved] = await run(db, [
      db.prepare(TOO_OLD).bind(Date.now() - DAYS_KEPT * DAY),
      db.prepare(LEFT_OVER),
      // One statement checks the room and saves. It returns no row if there is none left.
      db.prepare(`INSERT INTO recordings (id, made, size, key, about) SELECT ?1, ?2, ?3, ?4, ?5
        WHERE (SELECT COALESCE(SUM(size), 0) FROM recordings) + ?3 <= ?6 RETURNING id`)
        .bind(id, Date.now(), sound.length + about.length, await hash(key), about, MOST_STORED),
      ...parts.map((part, i) => db.prepare(`INSERT INTO recording_sounds (id, part, sound)
        SELECT ?1, ?2, ?3 WHERE EXISTS (SELECT 1 FROM recordings WHERE id = ?1)`).bind(id, i, part)),
    ]);
    return saved.length ? answer(201, { id, key }) : no(507, 'There is no room left');
  } catch (error) {
    console.error('Could not save the recording:', error);
    return no(502, 'It could not be saved');
  }
}

export async function onRequestGet({ request, env: { VOICE_DB: db } }: Context) {
  if (!db) return no(503, 'Recordings are not set up');
  const id = idOf(request);
  if (!id) return no(400, 'Not a recording');
  try {
    const [[row], parts] = await run(db, [
      db.prepare('SELECT about FROM recordings WHERE id = ?1 AND made >= ?2').bind(id, Date.now() - DAYS_KEPT * DAY),
      db.prepare('SELECT sound FROM recording_sounds WHERE id = ?1 ORDER BY part').bind(id),
    ]) as [{ about: string }[], { sound: string }[]];
    return row ? answer(200, { ...JSON.parse(row.about), sound: parts.map(({ sound }) => sound).join('') }) : no(404, 'No such recording');
  } catch (error) {
    console.error('Could not read the recording:', error);
    return no(502, 'It could not be read');
  }
}

export async function onRequestDelete({ request, env: { VOICE_DB: db } }: Context) {
  if (!db) return no(503, 'Recordings are not set up');
  const id = idOf(request);
  if (!id) return no(400, 'Not a recording');
  try {
    const key = await hash(request.headers.get('X-Delete-Key') ?? '');
    const [gone] = await run(db, [
      db.prepare('DELETE FROM recordings WHERE id = ?1 AND key = ?2 RETURNING id').bind(id, key),
      db.prepare(LEFT_OVER),
    ]);
    return gone.length ? answer(200, {}) : no(404, 'No such recording, or not yours');
  } catch (error) {
    console.error('Could not delete the recording:', error);
    return no(502, 'It could not be deleted');
  }
}
