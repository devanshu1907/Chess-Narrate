// Every game is analysed twice in the same order: a quick look, then a deeper one that corrects it.
export const QUICK_DEPTH = 10;
export const DEEP_DEPTH = 14;

export interface Search {
  fen: string;
  depth: number;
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

// Quick looks come first. The deep pass starts only once nothing is waiting for one.
export function nextSearch(
  quickQueue: string[],
  positions: string[],
  evalCache: Record<string, number>,
  depthCache: Record<string, number>
): Search | null {
  if (quickQueue.length > 0) return { fen: quickQueue[0], depth: QUICK_DEPTH };
  const [fen] = unrefined(positions, evalCache, depthCache);
  return fen ? { fen, depth: DEEP_DEPTH } : null;
}
