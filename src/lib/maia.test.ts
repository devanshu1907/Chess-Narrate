import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { askMaia, loadMaia, stopMaia, type MaiaAnswer, type MaiaQuestion } from './maia';

// Stands in for the worker, and answers when the test says so
class FakeWorker extends EventTarget {
  static all: FakeWorker[] = [];
  questions: MaiaQuestion[] = [];
  terminate = vi.fn();
  constructor() {
    super();
    FakeWorker.all.push(this);
  }
  postMessage(question: MaiaQuestion) { this.questions.push(question); }
  say(data: MaiaAnswer) { this.dispatchEvent(new MessageEvent('message', { data })); }
}
const FENS = ['a position'];

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal('Worker', FakeWorker);
  FakeWorker.all = [];
});
afterEach(() => {
  stopMaia();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it('waits as long as the network is still arriving, then plays', async () => {
  const answer = askMaia(1500, FENS);
  const [worker] = FakeWorker.all;
  for (let i = 0; i < 10; i++) {
    vi.advanceTimersByTime(25_000);
    worker.say({ isArriving: true });
  }
  vi.advanceTimersByTime(25_000);
  worker.say({ id: worker.questions[0].id, move: 'e2e4' });
  expect(await answer).toBe('e2e4');
});

it('gives up when nothing arrives any more, and starts afresh', async () => {
  const answer = askMaia(1500, FENS);
  const failed = expect(answer).rejects.toThrow();
  FakeWorker.all[0].say({ isArriving: true });
  vi.advanceTimersByTime(30_000);
  await failed;
  expect(FakeWorker.all[0].terminate).toHaveBeenCalled();
  askMaia(1500, FENS).catch(() => {});
  expect(FakeWorker.all).toHaveLength(2);
});

it('fetches the network early in the same worker, with no time limit', async () => {
  const loading = loadMaia(1500);
  const [worker] = FakeWorker.all;
  vi.advanceTimersByTime(200_000);
  expect(worker.terminate).not.toHaveBeenCalled();
  const answer = askMaia(1500, FENS);
  expect(FakeWorker.all).toHaveLength(1);
  const [early, asked] = worker.questions;
  expect(early.fens).toBeUndefined();
  worker.say({ id: early.id });
  worker.say({ id: asked.id, move: 'd2d4' });
  await loading;
  expect(await answer).toBe('d2d4');
});

it('says so when the network cannot be loaded', async () => {
  const failed = expect(askMaia(1500, FENS)).rejects.toThrow();
  FakeWorker.all[0].say({ id: FakeWorker.all[0].questions[0].id, failed: true });
  await failed;
});
