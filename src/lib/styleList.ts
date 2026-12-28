// Every style there is, for the build and the tests. Not for the browser: it would download all of them.
import { CLASSIC, parseStyle, type Style } from './style';
import { isStyleId, type StyleInfo } from './styleId';

const files = import.meta.glob<string>('../data/styles/*.txt', { query: '?raw', import: 'default', eager: true });

export const STYLE_FILES = Object.entries(files)
  .map(([path, text]) => ({ id: path.split('/').at(-1)!.replace('.txt', ''), text }));

export const STYLES: Style[] = STYLE_FILES.map(({ id, text }) => {
  if (!isStyleId(id)) throw new Error(`${id}.txt: use small letters, numbers and dashes in the file's name`);
  return parseStyle(id, text);
});

// The menu: the classic one, the other English ones, then the other languages
export const STYLE_MENU: StyleInfo[] = [
  CLASSIC,
  ...STYLES.toSorted((a, b) => Number(a.language !== 'en') - Number(b.language !== 'en') || a.name.localeCompare(b.name)),
].map(({ id, name, language }) => ({ id, name, language }));
