import { isWhiteMoveIn, moveNumberIn } from '../lib/gameMoves';
import { gradeMove, type GradedGame } from '../lib/grade';

interface Props {
  game: GradedGame;
  current: number; // the move on the board, or -1 for the start
  onJump: (index: number) => void;
}

// Rows of two moves, White's and Black's, with a dot for how good each one was
export default function MoveList({ game, current, onJump }: Props) {
  const { moves } = game;
  const rows = [];
  // If Black moves first, the first row has no White move
  for (let i = isWhiteMoveIn(game, 0) ? 0 : -1; i < moves.length; i += 2) {
    const moveNum = moveNumberIn(game, Math.max(i, 0));
    const whiteMove = i >= 0 ? moves[i] : null;
    const blackMove = moves[i + 1];

    const whiteQuality = gradeMove(i, game);
    const blackQuality = gradeMove(i + 1, game);

    rows.push(
      <div key={moveNum} className="grid grid-cols-12 gap-2 py-1.5 px-3 border-b border-brand-hairline hover:bg-brand-canvas-soft2/50 text-sm font-mono items-center">
        <span className="col-span-2 text-brand-body text-xs">{moveNum}.</span>
        
        {whiteMove ? (
          <button
            onClick={() => onJump(i)}
            className={`col-span-5 text-left py-0.5 px-2 rounded-sm transition-colors flex items-center justify-between gap-1.5 focus-visible:ring-1 focus-visible:ring-brand-accent ${
              current === i 
                ? 'bg-brand-accent/10 text-brand-accent font-semibold border border-brand-accent/30' 
                : 'text-brand-ink hover:bg-brand-canvas-soft2'
            }`}
            aria-label={`Jump to move ${moveNum} white ${whiteMove.san}`}
          >
            <span>{whiteMove.san}</span>
            {whiteQuality && (
              <span 
                className={`w-2 h-2 rounded-full shrink-0 ${whiteQuality.badgeColor}`} 
                title={whiteQuality.label}
              />
            )}
          </button>
        ) : (
          <span className="col-span-5 px-2 text-brand-mute">...</span>
        )}

        {blackMove ? (
          <button
            onClick={() => onJump(i + 1)}
            className={`col-span-5 text-left py-0.5 px-2 rounded-sm transition-colors flex items-center justify-between gap-1.5 focus-visible:ring-1 focus-visible:ring-brand-accent ${
              current === i + 1 
                ? 'bg-brand-accent/10 text-brand-accent font-semibold border border-brand-accent/30' 
                : 'text-brand-ink hover:bg-brand-canvas-soft2'
            }`}
            aria-label={`Jump to move ${moveNum} black ${blackMove.san}`}
          >
            <span>{blackMove.san}</span>
            {blackQuality && (
              <span 
                className={`w-2 h-2 rounded-full shrink-0 ${blackQuality.badgeColor}`} 
                title={blackQuality.label}
              />
            )}
          </button>
        ) : (
          <span className="col-span-5"></span>
        )}
      </div>
    );
  }

  if (moves.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center h-full p-6 text-center select-none">
        <p className="text-brand-body font-sans text-sm mb-1.5">No moves to display.</p>
        <p className="text-[11px] text-brand-mute font-mono">Paste PGN to analyze a full game, or move pieces manually.</p>
      </div>
    );
  }

  return <div className="divide-y divide-brand-hairline overflow-y-auto max-h-[340px] pr-1">{rows}</div>;
}
