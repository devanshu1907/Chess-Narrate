import { afterEach, expect, it, vi } from 'vitest';
import { sendLink } from './sendLink';

const LINK = 'https://example.test/g/?m=abc&s=b';
const writeText = vi.fn(async () => {});
const prompt = vi.fn();
const gtag = vi.fn();
const setUp = (share?: () => Promise<void>) => {
  vi.stubGlobal('navigator', { share, clipboard: { writeText } });
  vi.stubGlobal('window', { prompt, gtag });
};
afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

it('opens the share menu with the link in it', async () => {
  const share = vi.fn(async () => {});
  setUp(share);
  expect(await sendLink(LINK)).toBe(false);
  expect(share).toHaveBeenCalledWith({ url: LINK });
  expect(writeText).not.toHaveBeenCalled();
  expect(gtag).toHaveBeenCalledExactlyOnceWith('event', 'link_shared', {}); // the link holds the game, so it stays out
});

it('does nothing more if the menu is closed', async () => {
  setUp(async () => { throw new DOMException('closed', 'AbortError'); });
  expect(await sendLink(LINK)).toBe(false);
  expect(writeText).not.toHaveBeenCalled();
  expect(gtag).not.toHaveBeenCalled();
});

it('copies if there is no menu, or it does not open', async () => {
  setUp();
  expect(await sendLink(LINK)).toBe(true);
  setUp(async () => { throw new DOMException('no', 'NotAllowedError'); });
  expect(await sendLink(LINK)).toBe(true);
  expect(writeText).toHaveBeenCalledTimes(2);
  expect(gtag).toHaveBeenCalledTimes(2);
});

it('shows the link if it cannot be copied either', async () => {
  setUp();
  writeText.mockRejectedValueOnce(new Error('no'));
  expect(await sendLink(LINK)).toBe(false);
  expect(prompt).toHaveBeenCalledWith('Copy this:', LINK);
  expect(gtag).not.toHaveBeenCalled();
});
