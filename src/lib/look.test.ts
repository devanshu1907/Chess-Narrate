import { existsSync } from 'node:fs';
import { afterEach, expect, it, vi } from 'vitest';
import { BOARDS, PIECES, savedChoice } from './look';

afterEach(() => vi.unstubAllGlobals());

const store = (value: string | null) => vi.stubGlobal('localStorage', { getItem: () => value });

it('has a drawing for all twelve pieces in every set', () => {
  for (const { set } of Object.values(PIECES)) {
    expect(Object.keys(set)).toHaveLength(12);
    for (const draw of Object.values(set)) {
      const { src } = draw().props as { src?: string };
      if (src) expect(existsSync(`public${src}`), src).toBe(true);
    }
  }
});

it('keeps a saved choice, and ignores one it does not know', () => {
  store('wood');
  expect(savedChoice('x', BOARDS, 'slate')).toBe('wood');
  for (const bad of ['marble', 'toString', '', null]) {
    store(bad);
    expect(savedChoice('x', BOARDS, 'slate')).toBe('slate');
  }
});

it('falls back when the browser blocks storage', () => {
  vi.stubGlobal('localStorage', { getItem: () => { throw new Error('blocked'); } });
  expect(savedChoice('x', PIECES, 'classic')).toBe('classic');
});
