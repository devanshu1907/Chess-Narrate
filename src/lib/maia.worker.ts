// Maia thinks here, away from the page
import type { MaiaAnswer, MaiaQuestion } from './maia';
import { candidates, pickMove, readNet, type MaiaNet } from './maiaNet';

const nets = new Map<number, Promise<MaiaNet>>();

async function loadNet(rating: number): Promise<MaiaNet> {
  const response = await fetch(`/maia/maia-${rating}.pb.gz`);
  if (!response.ok) throw new Error(`Could not load Maia ${rating}`);
  const file = new Uint8Array(await response.arrayBuffer());
  // Some servers have the browser unzip it on the way
  if (file[0] !== 0x1f || file[1] !== 0x8b) return readNet(file);
  const unzipped = new Blob([file]).stream().pipeThrough(new DecompressionStream('gzip'));
  return readNet(new Uint8Array(await new Response(unzipped).arrayBuffer()));
}

onmessage = async ({ data: { id, rating, fens } }: MessageEvent<MaiaQuestion>) => {
  let answer: MaiaAnswer = { id };
  try {
    if (!nets.has(rating)) nets.set(rating, loadNet(rating));
    answer = { id, move: pickMove(candidates(await nets.get(rating)!, fens)) };
  } catch (error) {
    nets.delete(rating);
    console.error(error);
  }
  postMessage(answer);
};
