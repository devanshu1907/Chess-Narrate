// A style is one way to tell a game: as a football final, or in Spanish. Each is a text file in data/styles,
// where README.md explains how to write one. The classic style is in data/lines.ts and fills in what an English
// style leaves out.
import { ANALYST, BETTER, CALLER, LESSONS, YOUR_MOVE, type AnalystTopic, type CallerTopic } from '../data/lines';
import { MEMORY } from '../data/memoryLines';
import { CLIP, RADIO, RESULT } from '../data/radioLines';
import { CLASSIC_ID, styleAddress, type StyleInfo } from './styleId';
import { ENGLISH } from './words';

const CLASSIC_LINES = {
  caller: CALLER as Record<CallerTopic, string[]>,
  analyst: ANALYST as Record<AnalystTopic, string[]>,
  memory: MEMORY.neutral,
  ask: YOUR_MOVE.ask,
  verdicts: YOUR_MOVE.verdicts,
  better: BETTER,
  lessons: LESSONS,
  radio: RADIO,
  clip: CLIP,
  result: RESULT,
  words: ENGLISH,
};
export type Style = StyleInfo & typeof CLASSIC_LINES;

export const CLASSIC: Style = { id: CLASSIC_ID, name: 'Classic', language: 'en', ...CLASSIC_LINES };

type Tree = { [key: string]: Tree | string[] | string };

// "caller.checkmate" and so on: everything a style can say
const pathsIn = (tree: Tree, start = ''): string[] =>
  Object.entries(tree).flatMap(([key, value]) =>
    typeof value === 'string' || Array.isArray(value) ? [start + key] : pathsIn(value, `${start}${key}.`));
const PATHS = pathsIn(CLASSIC_LINES as unknown as Tree);

const find = (tree: Tree, path: string) =>
  path.split('.').reduce<Tree[string] | undefined>((at, key) =>
    (at && typeof at === 'object' && !Array.isArray(at) && Object.hasOwn(at, key) ? at[key] : undefined), tree);

function put(tree: Tree, path: string, value: string | string[]) {
  const keys = path.split('.');
  const last = keys.pop()!;
  (keys.reduce<Tree>((at, key) => at[key] as Tree, tree))[last] = value;
}

// Throws an error that says which line of the file is wrong
export function parseStyle(id: string, file: string): Style {
  const lines = structuredClone(CLASSIC_LINES);
  const tree = lines as unknown as Tree;
  const info: Record<string, string> = {};
  const given = new Set<string>();
  let section = '';

  file.replace(/^\uFEFF/, '').split(/\r?\n/).forEach((raw, i) => {
    const line = raw.trim();
    const wrong = (reason: string) => new Error(`${id}.txt, line ${i + 1}: ${reason}`);
    if (!line || line.startsWith('#')) return;

    const heading = line.match(/^\[(.+)\]$/)?.[1];
    if (heading) {
      const value = find(tree, heading);
      if (value === undefined || typeof value === 'string') throw wrong(`there is no section called [${heading}]`);
      if (Array.isArray(value)) {
        if (given.has(heading)) throw wrong(`[${heading}] is there twice`);
        given.add(heading);
        put(tree, heading, []); // these lines replace the classic ones
      }
      section = heading;
      return;
    }

    const lineList = section && find(tree, section);
    if (Array.isArray(lineList)) {
      lineList.push(line);
      return;
    }
    const [, key, value] = line.match(/^([\w.]+)\s*=\s*(.+)$/) ?? [];
    if (!key) throw wrong('this should look like "key = words"');
    if (!section) {
      if (key !== 'name' && key !== 'language') throw wrong(`only the name and the language go before the first section`);
      info[key] = value;
      return;
    }
    const path = `${section}.${key}`;
    if (typeof find(tree, path) !== 'string') throw wrong(`[${section}] has nothing called "${key}"`);
    if (given.has(path)) throw wrong(`"${key}" is there twice`);
    given.add(path);
    put(tree, path, value);
  });

  const { name, language } = info;
  if (!name || !language) throw new Error(`${id}.txt needs a name and a language at the top`);
  const empty = PATHS.filter((path) => !find(tree, path)?.length);
  if (empty.length) throw new Error(`${id}.txt has nothing under: ${empty.join(', ')}`);
  if (language === 'en') {
    // The voices on our server only know the English words we have
    if ([...given].some((path) => path.startsWith('words.'))) throw new Error(`${id}.txt is in English, so it can't have [words]`);
  } else {
    const missing = PATHS.filter((path) => !given.has(path));
    if (missing.length) throw new Error(`${id}.txt isn't in English, so it needs everything. Missing: ${missing.join(', ')}`);
  }
  return { id, name, language, ...lines };
}

const loading = new Map<string, Promise<Style>>();

// Gets a style when it's needed, so visitors only download the one they chose
export function loadStyle(id: string): Promise<Style> {
  if (id === CLASSIC_ID) return Promise.resolve(CLASSIC);
  let style = loading.get(id);
  if (!style) {
    style = fetch(styleAddress(id)).then(async (response) => {
      if (!response.ok) throw new Error(`No style called ${id}`);
      return parseStyle(id, await response.text());
    });
    style.catch(() => loading.delete(id)); // so it can be tried again
    loading.set(id, style);
  }
  return style;
}
