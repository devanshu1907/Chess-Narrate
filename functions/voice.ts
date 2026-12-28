// Says one line of a broadcast in a natural voice, like /voice?who=caller&text=... The voices are Cloudflare's own,
// and what we use of them fits in its free daily allowance. The visitor's browser voices take over when this says no.
//
// It needs a Workers AI binding called AI and a D1 database bound as VOICE_DB. Without both it says nothing at all:
// no database means no limit. README.md explains how to set them up.
import { book, correct, left, limitFrom, today } from '../src/lib/dailyLimit';
import { sayable } from '../src/lib/sayable';
import { isLineOf, isOurLine } from '../src/lib/spokenLines';
import { isStamped } from '../src/lib/stamp';
import { parseStyle, type Style } from '../src/lib/style';
import { isStyleId, styleAddress } from '../src/lib/styleId';

interface Env {
  AI?: Ai;
  ASSETS?: { fetch(url: string): Promise<Response> }; // the site's own files. Cloudflare always adds it.
  VOICE_DB?: D1Database;
  VOICE_LETTERS_A_DAY?: string;
  GEMINI_API_KEY?: string; // only if an AI may reword the lines, see polish.ts
}

// Cloudflare gives away 10,000 "neurons" a day, and 1000 letters take 1364. That is 7333 letters, less a margin.
const LETTERS_A_DAY = 7000;
// A radio show needs as many as two or three broadcasts, so it stops at this part of the limit. The rest is for broadcasts.
const RADIO_PART = 0.5;
const USE = 'letters spoken';

const MODEL = '@cf/deepgram/aura-1';
const SPEAKERS: Record<string, string> = {
  caller: 'asteria', // clear and energetic
  analyst: 'orion', // calm
};
const TIMEOUT = 20_000;
const KEEP = 'public, max-age=2592000'; // 30 days: a line always sounds the same
const USED_UP = /3036|daily free allocation/;

const no = (status: number, reason: string) =>
  new Response(reason, { status, headers: { 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' } });

class Refusal extends Error {}

// The line as an MP3 file
async function record(ai: Ai, who: string, text: string) {
  const response = await ai.run(MODEL, { text, speaker: SPEAKERS[who] }, { returnRawResponse: true }).catch((error) => {
    throw new Refusal(String(error));
  });
  const isAudio = !response.headers.get('Content-Type')?.includes('json');
  if (!response.ok || !isAudio) throw new Refusal(`${response.status} ${(await response.text()).slice(0, 500)}`);
  const audio = await response.arrayBuffer();
  if (!audio.byteLength) throw new Error('There was no audio in the reply');
  return audio;
}

const styles = new Map<string, Style>(); // read once, because they only change with a new version of the site

// Whether it is a line from the style's text file. The voices only speak English.
async function isFromStyle(env: Env, origin: string, id: string, text: string) {
  if (!env.ASSETS || !isStyleId(id)) return false;
  try {
    let style = styles.get(id);
    if (!style) {
      const file = await env.ASSETS.fetch(origin + styleAddress(id));
      if (!file.ok || !file.headers.get('Content-Type')?.startsWith('text/plain')) return false;
      style = parseStyle(id, await file.text());
      styles.set(id, style);
    }
    return style.language === 'en' && isLineOf(style, text);
  } catch (error) {
    console.error('Could not read the style:', error);
    return false;
  }
}

export async function onRequestGet({ request, env, waitUntil }: { request: Request; env: Env; waitUntil(work: Promise<unknown>): void }) {
  const { AI: ai, VOICE_DB: db, GEMINI_API_KEY: key } = env;
  if (!ai || !db) return no(503, 'The voices are not set up');

  // Not for other sites. A script can lie about this, but the limit holds for it too.
  const from = request.headers.get('Sec-Fetch-Site');
  if (from && from !== 'same-origin') return no(403, 'Only for this site');

  const url = new URL(request.url);
  const day = today();
  const isRadio = url.searchParams.get('for') === 'radio';
  const limit = Math.floor(limitFrom(env.VOICE_LETTERS_A_DAY, LETTERS_A_DAY) * (isRadio ? RADIO_PART : 1));

  // /voice?left&for=radio says how many letters are left, so nobody starts a show that can't be finished
  if (url.searchParams.has('left')) {
    try {
      return Response.json({ left: await left(db, USE, day, limit) }, { headers: { 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' } });
    } catch (error) {
      console.error('Could not count the letters:', error);
      return no(503, 'The voices are not available');
    }
  }

  const who = url.searchParams.get('who') ?? '';
  const text = url.searchParams.get('text') ?? '';
  const isOurs = Object.hasOwn(SPEAKERS, who)
    && (isOurLine(text) || (await isFromStyle(env, url.origin, url.searchParams.get('style') ?? '', text)) || (!!key && (await isStamped(key, `${who} ${text}`, url.searchParams.get('stamp') ?? ''))));
  if (!isOurs) return no(400, 'Not a line of ours');

  // Rebuilt from the parts we checked, so an extra ?x=1 can't use up the allowance twice for the same line.
  // It holds what is really said, so a line is made again when we change how it is spelled.
  const spoken = sayable(text);
  const cacheKey = `${url.origin}/voice?${new URLSearchParams({ who, spoken })}`;
  const cache = (caches as unknown as { default: Cache }).default;
  const saved = await cache.match(cacheKey);
  if (saved) return saved;

  try {
    if (!(await book(db, USE, day, spoken.length, limit))) return no(429, 'That was all for today');
  } catch (error) {
    console.error('Could not count the letters:', error);
    return no(503, 'The voices are not available');
  }

  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const audio = await Promise.race([
      record(ai, who, spoken),
      new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new Error('Too slow')), TIMEOUT); }),
    ]);
    const answer = new Response(audio, {
      headers: { 'Content-Type': 'audio/mpeg', 'Cache-Control': KEEP, 'X-Robots-Tag': 'noindex', 'Cross-Origin-Resource-Policy': 'same-origin' },
    });
    waitUntil(cache.put(cacheKey, answer.clone()));
    return answer;
  } catch (error) {
    console.error('Could not get the voice:', error);
    // A refusal uses nothing. After anything else the line may have been made, so its letters stay booked.
    if (error instanceof Refusal) {
      waitUntil(correct(db, USE, day, -spoken.length).catch((reason) => console.error('Could not correct the letters:', reason)));
      // Something else on this account can use up the allowance too. Then there is no point in asking for the next line.
      if (USED_UP.test(error.message)) return no(429, 'That was all for today');
    }
    return no(502, 'The voice did not answer');
  } finally {
    clearTimeout(timer);
  }
}
