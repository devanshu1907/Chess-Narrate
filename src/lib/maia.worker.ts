// Maia thinks here, away from the page
import type { MaiaAnswer, MaiaQuestion } from './maia';
import { candidates, pickMove, readNet, type MaiaNet } from './maiaNet';

const nets = new Map<number, Promise<MaiaNet>>();
const say = (answer: MaiaAnswer) => postMessage(answer);

async function loadNet(rating: number): Promise<MaiaNet> {
  const response = await fetch(`/maia/maia-${rating}.pb.gz`);
  if (!response.ok || !response.body) throw new Error(`Could not load Maia ${rating}`);
  // Each piece is reported, so the page knows a slow download from a dead one
  const arriving = response.body.pipeThrough(new TransformStream<Uint8Array, Uint8Array>({
    transform(piece, controller) {
      say({ isArriving: true });
      controller.enqueue(piece);
    },
  }));
  const file = new Uint8Array(await new Response(arriving).arrayBuffer());
  // Some servers have the browser unzip it on the way
  if (file[0] !== 0x1f || file[1] !== 0x8b) return readNet(file);
  const unzipped = new Blob([file]).stream().pipeThrough(new DecompressionStream('gzip'));
  return readNet(new Uint8Array(await new Response(unzipped).arrayBuffer()));
}

onmessage = async ({ data: { id, rating, fens } }: MessageEvent<MaiaQuestion>) => {
  try {
    if (!nets.has(rating)) nets.set(rating, loadNet(rating));
    const net = await nets.get(rating)!;
    say({ id, move: fens && pickMove(candidates(net, fens)) });
  } catch (error) {
    nets.delete(rating);
    console.error(error);
    say({ id, failed: true });
  }
};
