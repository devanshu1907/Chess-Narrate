import { formatClock, type Player } from '../lib/pgn';

interface Props {
  color: 'white' | 'black';
  player: Player;
  score?: string; // "1", "0" or "½" once the game is decided
  clock?: number; // seconds left
}

// One player's name, rating, score and clock, shown at their side of the board
export default function PlayerBar({ color, player, score, clock }: Props) {
  return (
    <div data-player={color} className="flex items-center gap-2 h-7 w-full max-w-[500px] text-sm">
      <span
        role="img"
        aria-label={color === 'white' ? 'White' : 'Black'}
        className={`w-3 h-3 shrink-0 rounded-xs border border-brand-hairline-strong ${color === 'white' ? 'bg-[#f4f4f4]' : 'bg-[#262626]'}`}
      />
      <span className="font-semibold text-brand-ink truncate">{player.name}</span>
      {player.rating && <span className="text-brand-body">{player.rating}</span>}
      <span className="ml-auto flex items-center gap-3 font-mono text-brand-ink">
        {score && <span aria-label={`Score ${score}`} className="font-bold">{score}</span>}
        {clock !== undefined && (
          <span aria-label={`Clock ${formatClock(clock)}`} className="px-2 rounded-sm bg-brand-canvas-soft2 border border-brand-hairline tabular-nums">
            {formatClock(clock)}
          </span>
        )}
      </span>
    </div>
  );
}
