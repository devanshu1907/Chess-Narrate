// Opening names from Lichess's public-domain list, in public/openings.json (see scripts/build-openings.mjs).

export type OpeningNames = Record<string, string>; // openingKey(FEN) -> name

export interface Opening {
  name: string;
  moves: number; // how many half-moves the game stayed in known openings
}

// The pieces, the side to move and castling. Leaving out the move counters lets a game match an
// opening it reached by a different move order.
export const openingKey = (fen: string) => fen.split(' ').slice(0, 3).join(' ');

// The last named position in the game wins, because it is the most exact name
export function findOpening(moves: { fen: string }[], names: OpeningNames): Opening | null {
  for (let i = moves.length - 1; i >= 0; i--) {
    const key = openingKey(moves[i].fen);
    if (Object.hasOwn(names, key)) return { name: names[key], moves: i + 1 };
  }
  return null;
}

let loading: Promise<OpeningNames> | null = null;

// Downloads the list once, the first time a game needs it
export function loadOpenings(): Promise<OpeningNames> {
  loading ??= fetch('/openings.json')
    .then((response) => {
      if (!response.ok) throw new Error(`openings.json: ${response.status}`);
      return response.json();
    })
    .catch((error) => {
      loading = null; // so the next game tries again
      throw error;
    });
  return loading;
}
