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
  const onFail = vi.fn();
  openEngine(onFail).dispatchEvent(new MessageEvent('message', { data: 'Stockfish 19' }));
  openEngine(onFail).terminate();
  vi.advanceTimersByTime(60_000);
  expect(report).not.toHaveBeenCalled();
  expect(onFail).not.toHaveBeenCalled();
});

it('tells whoever opened it that it failed', () => {
  const onBreak = vi.fn();
  openEngine(onBreak).dispatchEvent(new Event('error'));
  expect(onBreak).toHaveBeenCalled();
  const onNoStart = vi.fn();
  openEngine(onNoStart);
  vi.advanceTimersByTime(59_000);
  expect(onNoStart).not.toHaveBeenCalled();
  vi.advanceTimersByTime(1000);
  expect(onNoStart).toHaveBeenCalledOnce();
});

it('counts a judge that gives no answer', async () => {
  const failed = expect(createJudge().score('8/8/8/8/8/8/8/K1k5 w - - 0 1')).rejects.toThrow();
  vi.advanceTimersByTime(15_000);
  await failed;
  expect(report).toHaveBeenCalledWith('engine');
});
