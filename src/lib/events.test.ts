import { afterEach, beforeEach, expect, it, vi } from 'vitest';

const gtag = vi.fn();
let events: typeof import('./events');

beforeEach(async () => {
  vi.resetModules(); // it remembers what it has counted
  vi.useFakeTimers();
  vi.stubGlobal('window', { gtag });
  events = await import('./events');
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  gtag.mockReset();
});

it('hands the event to Google Analytics', () => {
  events.track('broadcast_started', { game: 'username' });
  expect(gtag).toHaveBeenCalledExactlyOnceWith('event', 'broadcast_started', { game: 'username' });
});

it('does nothing if Google Analytics is missing or broken', () => {
  vi.stubGlobal('window', {});
  expect(() => events.track('link_shared', {})).not.toThrow();
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  vi.stubGlobal('window', { gtag: () => { throw new Error('no'); } });
  expect(() => events.track('link_shared', {})).not.toThrow();
});

it('counts each broken part once, and not while the page is being left', () => {
  events.report('engine');
  events.report('engine');
  events.report('voice');
  expect(gtag).not.toHaveBeenCalled();
  vi.runAllTimers();
  expect(gtag.mock.calls).toEqual([
    ['event', 'something_broke', { part: 'engine' }],
    ['event', 'something_broke', { part: 'voice' }],
  ]);
});

it('only takes errors from our own files', () => {
  const at = (message: string, stack = '') => Object.assign(new Error(message), { stack });
  const SITE = 'https://chessnarrate.com';
  expect(events.isOurs(at('x is undefined', `at f (${SITE}/_astro/a.js:1:2)`), SITE)).toBe(true);
  expect(events.isOurs(at(`Failed to fetch dynamically imported module: ${SITE}/_astro/b.js`), SITE)).toBe(true);
  expect(events.isOurs(at('x is undefined', 'at f (chrome-extension://abc/a.js:1:2)'), SITE)).toBe(false);
  expect(events.isOurs(null, SITE)).toBe(false); // "ResizeObserver loop" comes without an error
});
