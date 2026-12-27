// What the AI is asked for when it freshens up the commentators' lines, and what we keep of its answer
import { factsOf, HARMLESS, saysTheSame } from './check';

export interface Pair {
  caller: string;
  analyst: string;
}

export const MOST_PAIRS = 10; // as many big moments as a game can have
export const MODEL = 'gemini-3.5-flash-lite';
const MOST_TOKENS = 4000; // at most one cent

// Only the written lines go out, with the facts in each. No names, no moves of the rest of the game.
export function polishRequest(pairs: Pair[]) {
  const lines = pairs.flatMap(({ caller, analyst }) => [caller, analyst])
    .map((line, i) => ({ id: i, who: i % 2 ? 'analyst' : 'caller', line, keep: factsOf(line) }));
  return {
    model: MODEL,
    store: false,
    system_instruction: `Two commentators talk about a chess game. The caller is excited, the analyst is calm.
Reword each line so that it sounds fresh and spoken. Give two different versions of each.
A program checks every version and throws it away if it breaks one of these rules:
- "keep" holds the facts of a line. Use all of them, in exactly that order, and state no others.
- Besides those you may only use these words: ${HARMLESS.join(' ')}.
- You may write "captures" or "grabs" for "takes", "hits" for "attacks", and "tumbles" for "falls". "us" also stands for we and our, and "them" for they and their.
- Never use a question mark unless the line has one. Keep facts that share a sentence in one sentence.
- Keep it short: at most ten more words than the line.
Example: "Knight takes f7. That is a blunder!" can become "Oh my, look at this, friends! Knight captures f7, and it is a blunder!"`,
    input: JSON.stringify(lines),
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: {
        type: 'array',
        items: {
          type: 'object',
          properties: { id: { type: 'integer' }, versions: { type: 'array', items: { type: 'string' } } },
          required: ['id', 'versions'],
        },
      },
    },
    generation_config: { max_output_tokens: MOST_TOKENS, thinking_level: 'minimal', temperature: 1 },
  };
}

// For each line, the first version that says the same and wasn't used yet, or null to keep the written one.
// Every version is checked, whatever the answer looks like.
export function choose(pairs: Pair[], answer: unknown): { caller: string | null; analyst: string | null }[] {
  const versions = new Map<unknown, unknown[]>();
  for (const item of Array.isArray(answer) ? answer : []) {
    if (Array.isArray(item?.versions)) versions.set(item.id, item.versions);
  }
  const used = new Set<string>();
  const pick = (id: number, written: string) => {
    for (const version of versions.get(id) ?? []) {
      if (typeof version !== 'string') continue;
      const line = version.replace(/\u2019/g, "'").replace(/\s+/g, ' ').trim();
      if (line === written || used.has(line) || !saysTheSame(line, written)) continue;
      used.add(line);
      return line;
    }
    return null;
  };
  return pairs.map(({ caller, analyst }, i) => ({ caller: pick(i * 2, caller), analyst: pick(i * 2 + 1, analyst) }));
}

interface Reply {
  steps?: { type: string; content?: { type: string; text?: string }[] }[];
}

export function readReply(reply: Reply): unknown {
  const text = reply.steps?.filter(({ type }) => type === 'model_output')
    .flatMap(({ content }) => content ?? []).filter(({ type }) => type === 'text').map(({ text }) => text).join('') ?? '';
  try {
    return JSON.parse(text);
  } catch {
    return null; // cut off, or not JSON at all
  }
}
