import { afterEach, expect, it, vi } from 'vitest';
import { track } from './events';

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

it('hands the event to Google Analytics', () => {
  const gtag = vi.fn();
  vi.stubGlobal('window', { gtag });
  track('broadcast_started', { game: 'username' });
  expect(gtag).toHaveBeenCalledExactlyOnceWith('event', 'broadcast_started', { game: 'username' });
});

it('does nothing if Google Analytics is missing or broken', () => {
  vi.stubGlobal('window', {});
  expect(() => track('link_shared', {})).not.toThrow();
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  vi.stubGlobal('window', { gtag: () => { throw new Error('no'); } });
  expect(() => track('link_shared', {})).not.toThrow();
});
