import { useMemo } from 'react';
import { findOpening, mainLine, predictMoves, writeLine, type OpeningBook } from '../lib/openings';

interface Props {
  book: OpeningBook;
  startFen: string;
  moves: { san: string; fen: string }[];
  current: number; // the move on the board, or -1 for the start
  heading: string; // above the predicted moves
}

// The opening on the board, and where the game is likely to go from here
export default function OpeningPanel({ book, startFen, moves, current, heading }: Props) {
  const { opening, isKnown, next, line } = useMemo(() => {
    const fen = current < 0 ? startFen : moves[current].fen;
    const next = predictMoves(fen, book);
    const opening = findOpening(moves.slice(0, current + 1), book.names);
    return { opening, next, isKnown: next.length > 0 || opening?.moves === current + 1, line: mainLine(fen, book) };
  }, [book, startFen, moves, current]);
  if (!opening && next.length === 0) return null; // a set position, far from any opening

  const played = moves[current + 1]?.san; // when looking back at a game
  return (
    <section aria-label="Opening" className="mt-4 w-full max-w-[500px] bg-brand-canvas border border-brand-hairline rounded-md p-4 shadow-lvl2 flex flex-col gap-3">
      <div>
        <h2 className="text-xs text-brand-body">Opening</h2>
        <p className="text-base font-semibold text-brand-ink text-balance">{opening?.name ?? 'Starting position'}</p>
        {!isKnown && <p className="mt-1 text-sm text-brand-body">The game has left the known openings.</p>}
      </div>

      {next.length > 0 && (
        <div className="border-t border-brand-hairline pt-3">
          <h3 className="text-xs text-brand-body mb-1.5">{heading}</h3>
          <ol className="flex flex-col gap-1">
            {next.map(({ san, share, leadsTo }) => (
              <li key={san} className="relative overflow-hidden rounded-sm bg-brand-canvas-soft2 px-2.5 py-1.5 flex items-center gap-3 text-sm">
                <span aria-hidden="true" className="absolute inset-y-0 left-0 bg-brand-accent/15" style={{ width: `${share}%` }} />
                <b className="relative w-12 shrink-0 font-mono text-brand-ink">{san}</b>
                <span className="relative flex-1 min-w-0 truncate text-brand-body" title={leadsTo ?? undefined}>{leadsTo}</span>
                {san === played && <span className="relative shrink-0 text-xs font-semibold text-brand-accent">Played</span>}
                <span className="relative shrink-0 tabular-nums text-brand-ink">{share < 1 ? '<1' : Math.round(share)}%</span>
              </li>
            ))}
          </ol>
          {line.moves.length > 1 && (
            <p className="mt-2.5 text-sm text-brand-body">
              Most likely game: <span className="font-mono text-brand-ink">{writeLine(current < 0 ? startFen : moves[current].fen, line.moves)}</span>
              {line.name && line.name !== opening?.name && <>, the {line.name}</>}
            </p>
          )}
          <p className="mt-1.5 text-xs text-brand-body">Percentages are shares of the named opening lines, not of games played.</p>
        </div>
      )}
    </section>
  );
}
