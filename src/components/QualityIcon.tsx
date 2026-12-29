import type { MoveQuality } from '../lib/grade';
import { lookOf, ratingOf, type Rating } from '../lib/quality';

const line = { fill: 'none', stroke: 'currentColor', strokeLinecap: 'round', strokeLinejoin: 'round' } as const;

const DRAWINGS: Partial<Record<Rating, React.ReactNode>> = {
  best: <path fill="currentColor" d="M12 4.6l2.2 4.6 5 .7-3.6 3.5.9 5-4.5-2.4-4.5 2.4.9-5-3.6-3.5 5-.7z" />,
  excellent: <path fill="currentColor" d="M5.6 10.8h2.6v7H5.6zM9.4 10.9l2.7-5.7c1.3 0 2 .9 1.8 2.1l-.4 2.4h3.6c1 0 1.7.9 1.5 1.9l-1 4.8c-.2.8-.8 1.4-1.7 1.4H9.4z" />,
  good: <path {...line} strokeWidth="2.8" d="M7 12.6l3.4 3.4L17 8.8" />,
  book: <path fill="currentColor" d="M11.3 8.2C9.9 7 7.8 6.7 5.3 6.8v9.3c2.5-.1 4.6.2 6 1.4zM12.7 8.2c1.4-1.2 3.5-1.5 6-1.4v9.3c-2.5-.1-4.6.2-6 1.4z" />,
  only_move: <rect {...line} strokeWidth="2.6" x="7.3" y="7.3" width="9.4" height="9.4" rx="1" />,
};

// A round badge for a move's rating. The size comes from className.
export default function QualityIcon({ quality, className = 'w-4 h-4' }: { quality: MoveQuality | 'book'; className?: string }) {
  const rating = ratingOf(quality);
  const { label, symbol, color } = lookOf(quality);
  return (
    <svg viewBox="0 0 24 24" role="img" aria-label={label} className={`shrink-0 select-none ${className}`} style={{ color: rating === 'dubious' ? '#1c1400' : '#fff' }}>
      <title>{label}</title>
      <circle cx="12" cy="12" r="12" fill={color} />
      {DRAWINGS[rating] ?? (
        <text x="12" y="17.2" textAnchor="middle" fill="currentColor" fontSize="15" fontWeight="800" fontFamily="var(--font-sans)">
          {symbol}
        </text>
      )}
    </svg>
  );
}

// For the corner of the square a piece landed on
export const BOARD_BADGE = 'absolute top-0.5 right-0.5 z-10 w-5 h-5 md:w-6 md:h-6 drop-shadow-md pointer-events-none';
