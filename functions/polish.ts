// Lets an AI freshen up the commentators' lines for one broadcast, and only sends back what passed the check in
// src/lib/check.ts. Runs on Cloudflare, with the same database as
// voice.ts and a secret called GEMINI_API_KEY. Without the key the lines stay as written.
import { book, correct, limitFrom, today } from '../src/lib/dailyLimit';
import { choose, MOST_PAIRS, polishRequest, readReply, type Pair } from '../src/lib/polish';
import { isOurLine } from '../src/lib/spokenLines';
import { stamp } from '../src/lib/stamp';

interface Env {
  GEMINI_API_KEY?: string;
  VOICE_DB?: D1Database;
  POLISHES_A_DAY?: string;
}

const POLISHES_A_DAY = 50; // about half a cent each, and never more than two
const TIMEOUT = 10_000;
const LONGEST_REQUEST = 8000; // letters
const KEEP = 'public, max-age=2592000'; // 30 days, so the same broadcast is only paid for once

const reply = (status: number, body: unknown, keep = 'no-store') =>
  Response.json(body, { status, headers: { 'Cache-Control': keep, 'X-Robots-Tag': 'noindex' } });

// Null unless it holds nothing but our own written lines
function readPairs(body: string): Pair[] | null {
  if (body.length > LONGEST_REQUEST) return null;
  try {
    const pairs: unknown = JSON.parse(body);
    if (!Array.isArray(pairs) || !pairs.length || pairs.length > MOST_PAIRS) return null;
    const isOurs = (line: unknown): line is string => typeof line === 'string' && isOurLine(line);
    return pairs.every((pair) => isOurs(pair?.caller) && isOurs(pair?.analyst))
      ? pairs.map(({ caller, analyst }) => ({ caller, analyst })) : null;
  } catch {
    return null;
  }
}

export async function onRequestPost({ request, env, waitUntil }: { request: Request; env: Env; waitUntil(work: Promise<unknown>): void }) {
  const { GEMINI_API_KEY: key, VOICE_DB: db } = env;
  if (!key || !db) return reply(503, 'The polish is not set up');
  const from = request.headers.get('Sec-Fetch-Site');
  if (from && from !== 'same-origin') return reply(403, 'Only for this site');
  const pairs = readPairs(await request.text());
  if (!pairs) return reply(400, 'Not our lines');

  const hash = await stamp('', JSON.stringify(pairs)); // just a short name for the cache
  const cacheKey = `${new URL(request.url).origin}/polish?${hash}`;
  const cache = (caches as unknown as { default: Cache }).default;
  const saved = await cache.match(cacheKey);
  if (saved) return saved;

  const day = today();
  try {
    if (!(await book(db, 'polishes', day, 1, limitFrom(env.POLISHES_A_DAY, POLISHES_A_DAY)))) return reply(429, 'That was all for today');
  } catch (error) {
    console.error('Could not count the request:', error);
    return reply(503, 'The polish is not available');
  }

  try {
    const response = await fetch('https://generativelanguage.googleapis.com/v1beta/interactions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
      signal: AbortSignal.timeout(TIMEOUT),
      body: JSON.stringify(polishRequest(pairs)),
    });
    if (!response.ok) {
      waitUntil(correct(db, 'polishes', day, -1).catch((error) => console.error('Could not correct the count:', error)));
      console.error('Gemini said no:', response.status, (await response.text()).slice(0, 500));
      return reply(502, 'The AI did not answer');
    }
    const chosen = choose(pairs, readReply(await response.json()));
    const withStamp = async (who: string, text: string | null) => text && { text, stamp: await stamp(key, `${who} ${text}`) };
    const lines = await Promise.all(chosen.map(async ({ caller, analyst }) => ({
      caller: await withStamp('caller', caller),
      analyst: await withStamp('analyst', analyst),
    })));
    console.log(`Kept ${chosen.flatMap(({ caller, analyst }) => [caller, analyst]).filter(Boolean).length} of ${pairs.length * 2} polished lines`);
    const answer = reply(200, lines, KEEP);
    waitUntil(cache.put(cacheKey, answer.clone()));
    return answer;
  } catch (error) {
    console.error('Could not polish the lines:', error);
    return reply(502, 'The AI did not answer');
  }
}
