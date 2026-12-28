import { afterEach, describe, expect, it, vi } from 'vitest';
import { planClip } from './clip';
import { commentate } from './commentary';
import { GAME_NAMES, loadGame } from './fixtures/load';
import { radioScript } from './radio';
import { isLineOf, isOurLine } from './spokenLines';
import { CLASSIC, loadStyle, parseStyle } from './style';
import { STYLE_FILES, STYLE_MENU, STYLES } from './styleList';
import { askLine, betterAnswer, verdictLine, type Verdict } from './yourMove';

const TOP = 'name = Test\nlanguage = en\n';
const NAMES = { white: { name: 'Ann' }, black: { name: 'Bo' } };
const VERDICTS = Object.keys(CLASSIC.verdicts) as Verdict[];

describe('a style file', () => {
  it('only has to hold what it changes', () => {
    const style = parseStyle('test', `${TOP}\n# A note\n[caller.castle]\n{call}. Home at last.\n\n[lessons]\ntime = Hurry up sooner.\n`);
    expect(style).toMatchObject({ id: 'test', name: 'Test', language: 'en' });
    expect(style.caller.castle).toEqual(['{call}. Home at last.']);
    expect(style.lessons).toEqual({ ...CLASSIC.lessons, time: 'Hurry up sooner.' });
    expect(style.analyst).toEqual(CLASSIC.analyst);
    expect(CLASSIC.caller.castle.length).toBeGreaterThan(1); // the classic one didn't change
  });

  it('can come from Windows', () => {
    expect(parseStyle('test', `\uFEFF${TOP}[ask]\nYour go.\n`.replaceAll('\n', '\r\n')).ask).toEqual(['Your go.']);
  });

  it.each([
    ['', /needs a name/],
    [`${TOP}[caller.goal]\nGoal!`, /line 3: there is no section called \[caller.goal\]/],
    [`${TOP}[caller.constructor]\nGoal!`, /no section/],
    [`${TOP}[ask]\nYour go.\n[ask]\nGo on.`, /line 5: \[ask\] is there twice/],
    [`${TOP}[ask]\n[lessons]\ntime = Hurry.`, /nothing under: ask/],
    [`${TOP}[lessons]\nluck = Be lucky.`, /line 4: \[lessons\] has nothing called "luck"/],
    [`${TOP}[lessons]\nBe lucky.`, /line 4: this should look like/],
    [`${TOP}Your go.`, /line 3/],
    [`${TOP}[words]\nwhite = Snow`, /can't have \[words\]/],
    ['name = Test\nlanguage = fr\n[ask]\nÀ vous.', /needs everything. Missing: caller.checkmate/],
  ])('says what is wrong with %j', (file, reason) => expect(() => parseStyle('test', file)).toThrow(reason));
});

it('has the classic style first in the menu, and other languages last', () => {
  expect(STYLE_MENU[0].id).toBe('classic');
  expect(STYLE_MENU).toHaveLength(STYLES.length + 1);
  const isEnglish = STYLE_MENU.map(({ language }) => language === 'en');
  expect(isEnglish.lastIndexOf(true)).toBeLessThan(isEnglish.includes(false) ? isEnglish.indexOf(false) : Infinity);
});

describe.each(STYLES.map((style) => [style.id, style] as const))('%s', (_, style) => {
  // Everything that is said or written about a game in this style
  const known = new Map<string, { spoken: string[]; written: string[] }>();
  const everything = (name: string) => {
    if (known.has(name)) return known.get(name)!;
    const game = loadGame(name);
    const commentary = commentate(game, null, style);
    const spoken = [
      ...commentary.flatMap(({ caller, analyst }) => [caller, analyst]),
      ...radioScript(game, commentary, { ...NAMES, result: '1-0' }, style).map(({ text }) => text),
      ...game.moves.flatMap((move, i) => [
        askLine(game, i, style),
        ...[betterAnswer(game, i, style)?.line ?? []].flat(),
        verdictLine(game, i, move, { verdict: VERDICTS[i % VERDICTS.length], chance: 60 }, style), // each one, in turns
      ]),
    ];
    const clip = planClip(game, commentary, null, 'white', style);
    const all = { spoken, written: [clip.hook, ...clip.question, clip.caller, ...clip.ending] };
    known.set(name, all);
    return all;
  };

  it.each(GAME_NAMES)('%s: fills every blank', (name) => {
    const { spoken, written } = everything(name);
    for (const text of [...spoken, ...written]) expect(text).not.toMatch(/[{}|]|undefined|NaN/);
  });

  if (style.language === 'en') {
    it.each(GAME_NAMES)('%s: the server knows every line', (name) => {
      expect(everything(name).spoken.filter((line) => !isOurLine(line) && !isLineOf(style, line))).toEqual([]);
    });
    it('gives nobody else a voice', () => expect(isLineOf(style, 'Buy my watches.')).toBe(false));
  } else {
    it.each(GAME_NAMES)('%s: has no English left in it', (name) => {
      const { spoken, written } = everything(name);
      for (const text of [...spoken, ...written]) expect(text).not.toMatch(/\b(the|white|black|knight|queen|move|castles|wins|points?)\b/i);
    });
  }
});

it('speaks Spanish with the right articles', () => {
  const spanish = STYLES.find(({ id }) => id === 'espanol')!;
  for (const name of GAME_NAMES) {
    const game = loadGame(name);
    const commentary = commentate(game, null, spanish);
    const said = [...commentary.flatMap(({ caller, analyst }) => [caller, analyst]), ...radioScript(game, commentary, null, spanish).map(({ text }) => text)];
    for (const text of said) {
      expect(text).not.toMatch(/\b(a|de) el\b/i);
      expect(text).not.toMatch(/(^|[.!?] )[a-zñ]/); // a sentence starts with a capital
      expect(text).not.toMatch(/\bun (torre|dama)\b|\bel (torre|dama)\b|\bla (peón|caballo|alfil|rey)\b/i);
    }
  }
});

describe('loading', () => {
  afterEach(() => void vi.unstubAllGlobals());

  it('gets a style once, and tries again after a failure', async () => {
    const [{ id, text }] = STYLE_FILES;
    const fetch = vi.fn(async () => new Response('Not found', { status: 404 }));
    vi.stubGlobal('fetch', fetch);
    await expect(loadStyle(id)).rejects.toThrow(id);
    fetch.mockImplementation(async () => new Response(text));
    expect((await loadStyle(id)).id).toBe(id);
    await loadStyle(id);
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(await loadStyle('classic')).toBe(CLASSIC);
  });
});
