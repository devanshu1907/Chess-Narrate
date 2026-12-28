// Every game is analysed in the same order each time: a quick look, a deeper one that corrects it, then a
// check on the engine's top choices to see whether any other move would have done.
export const QUICK_DEPTH = 10;
export const DEEP_DEPTH = 14;

export interface Search {
  fen: string;
  depth: number;
  lines: 1 | 2; // 2 also scores the second-best move
}

// Positions of the current game that have a quick score but not a deep one yet
export function unrefined(
  positions: string[],
  evalCache: Record<string, number>,
  depthCache: Record<string, number>
) {
  return [...new Set(positions)].filter(
    (fen) => evalCache[fen] !== undefined && (depthCache[fen] ?? 0) < DEEP_DEPTH
  );
}

// Positions where the player found the engine's best move, and we don't yet know how good the next best was
export function uncompared(
  startFen: string,
  moves: { from: string; to: string; fen: string; isOnlyMove?: boolean }[],
  bestMovesCache: Record<string, string>,
  gapCache: Record<string, number>
) {
  const before = (i: number) => (i === 0 ? startFen : moves[i - 1].fen);
  return moves.flatMap((move, i) => {
    const fen = before(i);
    const foundBest = bestMovesCache[fen]?.slice(0, 4) === move.from + move.to;
    return foundBest && !move.isOnlyMove && gapCache[fen] === undefined ? [fen] : [];
  });
}

// Roughly how much of the time each pass takes
const QUICK_SHARE = 0.25;
const DEEP_SHARE = 0.65;
const COMPARE_SHARE = 0.1;

// How far the three passes are with a game, from 0 to 1. It never goes down: the last pass only counts once the
// deeper one is done, because until then the engine can still change its mind about which positions need it.
export function progressOf(
  startFen: string,
  moves: Parameters<typeof uncompared>[1],
  { evalCache, depthCache, bestMovesCache, gapCache }: Record<'evalCache' | 'depthCache' | 'gapCache', Record<string, number>> & { bestMovesCache: Record<string, string> }
) {
  const positions = [...new Set([startFen, ...moves.map(({ fen }) => fen)])];
  const quick = positions.filter((fen) => evalCache[fen] !== undefined).length / positions.length;
  const deep = positions.filter((fen) => (depthCache[fen] ?? 0) >= DEEP_DEPTH).length / positions.length;
  let compared = 0;
  if (deep === 1) {
    const all = uncompared(startFen, moves, bestMovesCache, {}).length;
    compared = all ? 1 - uncompared(startFen, moves, bestMovesCache, gapCache).length / all : 1;
  }
  return quick * QUICK_SHARE + deep * DEEP_SHARE + compared * COMPARE_SHARE;
}

// Each pass starts only once nothing is waiting for the one before.
export function nextSearch(
  quickQueue: string[],
  toRefine: string[],
  toCompare: string[]
): Search | null {
  if (quickQueue.length > 0) return { fen: quickQueue[0], depth: QUICK_DEPTH, lines: 1 };
  if (toRefine.length > 0) return { fen: toRefine[0], depth: DEEP_DEPTH, lines: 1 };
  if (toCompare.length > 0) return { fen: toCompare[0], depth: QUICK_DEPTH, lines: 2 };
  return null;
}
