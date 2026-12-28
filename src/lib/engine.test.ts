import { afterEach, beforeEach, expect, it, vi } from 'vitest';

const report = vi.fn();
vi.mock('./events', () => ({ report }));
const { createJudge, openEngine } = await import('./engine');

class FakeWorker extends EventTarget {
  postMessage() {}
  terminate() {}
}
beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal('Worker', FakeWorker);
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  report.mockReset();
});

it('counts an engine that breaks or never starts', () => {
  openEngine().dispatchEvent(new Event('error'));
  expect(report).toHaveBeenCalledExactlyOnceWith('engine');
  report.mockReset();
  openEngine();
  vi.advanceTimersByTime(60_000);
  expect(report).toHaveBeenCalledWith('engine');
});

it('does not count one that runs, or that was stopped first', () => {
  openEngine().dispatchEvent(new MessageEvent('message', { data: 'Stockfish 19' }));
  openEngine().terminate();
  vi.advanceTimersByTime(60_000);
  expect(report).not.toHaveBeenCalled();
});

it('counts a judge that gives no answer', async () => {
  const failed = expect(createJudge().score('8/8/8/8/8/8/8/K1k5 w - - 0 1')).rejects.toThrow();
  vi.advanceTimersByTime(15_000);
  await failed;
  expect(report).toHaveBeenCalledWith('engine');
});
