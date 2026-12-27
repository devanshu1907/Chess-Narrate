// Says one line of a broadcast in a natural voice, like /voice?who=caller&text=... Runs on Cloudflare,
// so our Gemini key never reaches the browser. The visitor's own browser voices take over when this says no.
//
// It needs a secret called GEMINI_API_KEY and a D1 database bound as VOICE_DB. Without both it says nothing at all:
// no database means no limit. README.md explains how to set them up.
import { book, correct, limitFrom, today } from '../src/lib/dailyLimit';
import { isOurLine } from '../src/lib/spokenLines';
import { isStamped } from '../src/lib/stamp';

interface Env {
  GEMINI_API_KEY?: string;
  VOICE_DB?: D1Database;
  VOICE_SECONDS_A_DAY?: string;
}

// The most speech we pay for in a day. At the prices from January 1, 2027, that is about 36 cents.
const SECONDS_A_DAY = 1200;

const MODEL = 'gemini-3.8-flash-lite-tts';
const TOKENS_A_SECOND = 25; // of audio, which is what costs money
const TIMEOUT = 20_000;
const KEEP = 'public, max-age=2592000'; // 30 days: a line always sounds the same

const SPEAKERS: Record<string, { voice: string; style: string }> = {
  caller: { voice: 'Puck', style: 'an excited sports commentator calling a live final, quick and full of energy' },
  analyst: { voice: 'Charon', style: 'a calm expert next to the commentator, warm and clear' },
};

const no = (status: number, reason: string) =>
  new Response(reason, { status, headers: { 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' } });

// Far longer than any line should take. This much is booked first and corrected afterwards,
// so visitors who press Play at the same moment can't go over the limit together.
const mostSeconds = (text: string) => Math.ceil(5 + text.length / 6);

const askGemini = (key: string, who: string, text: string, seconds: number) =>
  fetch('https://generativelanguage.googleapis.com/v1beta/interactions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
    signal: AbortSignal.timeout(TIMEOUT),
    body: JSON.stringify({
      model: MODEL,
      store: false,
      input: [{
        type: 'user_input',
        content: [{ type: 'text', text, annotations: [{ type: 'speech_metadata', style: SPEAKERS[who].style }] }],
      }],
      response_format: { type: 'audio' },
      generation_config: { max_output_tokens: seconds * TOKENS_A_SECOND, speech_config: [{ voice: SPEAKERS[who].voice }] },
    }),
  });

interface Reply {
  steps?: { type: string; content?: { type: string; data?: string }[] }[];
}

// The model sends a whole WAV file
function readAudio(reply: Reply) {
  const data = reply.steps?.flatMap(({ content }) => content ?? []).find(({ type, data }) => type === 'audio' && data)?.data;
  return data ? Uint8Array.from(atob(data), (char) => char.charCodeAt(0)) : null;
}

export async function onRequestGet({ request, env, waitUntil }: { request: Request; env: Env; waitUntil(work: Promise<unknown>): void }) {
  const { GEMINI_API_KEY: key, VOICE_DB: db } = env;
  if (!key || !db) return no(503, 'The voices are not set up');

  // Not for other sites. A script can lie about this, but the limit holds for it too.
  const from = request.headers.get('Sec-Fetch-Site');
  if (from && from !== 'same-origin') return no(403, 'Only for this site');

  const url = new URL(request.url);
  const who = url.searchParams.get('who') ?? '';
  const text = url.searchParams.get('text') ?? '';
  const isOurs = Object.hasOwn(SPEAKERS, who)
    && (isOurLine(text) || (await isStamped(key, `${who} ${text}`, url.searchParams.get('stamp') ?? '')));
  if (!isOurs) return no(400, 'Not a line of ours');

  // Rebuilt from the parts we checked, so an extra ?x=1 can't make us pay for the same line twice
  const cacheKey = `${url.origin}/voice?${new URLSearchParams({ who, text })}`;
  const cache = (caches as unknown as { default: Cache }).default;
  const saved = await cache.match(cacheKey);
  if (saved) return saved;

  const day = today();
  const booked = mostSeconds(text);
  try {
    const limit = limitFrom(env.VOICE_SECONDS_A_DAY, SECONDS_A_DAY);
    if (!(await book(db, 'seconds of speech', day, booked, limit))) return no(429, 'That was all for today');
  } catch (error) {
    console.error('Could not count the seconds:', error);
    return no(503, 'The voices are not available');
  }
  const settle = (seconds: number) =>
    waitUntil(correct(db, 'seconds of speech', day, seconds - booked).catch((error) => console.error('Could not correct the seconds:', error)));

  try {
    const response = await askGemini(key, who, text, booked);
    if (!response.ok) {
      settle(0); // Google doesn't charge for a refusal
      console.error('Gemini said no:', response.status, (await response.text()).slice(0, 500));
      return no(502, 'The voice did not answer');
    }
    const audio = readAudio(await response.json());
    if (!audio) throw new Error('There was no audio in the reply');
    // From the file itself: 44 bytes of header, then so many bytes a second
    const bytesASecond = new DataView(audio.buffer).getUint32(28, true);
    settle(Math.ceil((audio.length - 44) / bytesASecond));

    const answer = new Response(audio, {
      headers: { 'Content-Type': 'audio/wav', 'Cache-Control': KEEP, 'X-Robots-Tag': 'noindex', 'Cross-Origin-Resource-Policy': 'same-origin' },
    });
    waitUntil(cache.put(cacheKey, answer.clone()));
    return answer;
  } catch (error) {
    // We may have to pay for this one, so its seconds stay booked
    console.error('Could not get the voice:', error);
    return no(502, 'The voice did not answer');
  }
}
