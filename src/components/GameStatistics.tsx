import { Fragment } from 'react';
import { countQualities } from '../lib/gameMoves';
import type { GradedGame } from '../lib/grade';

const CATEGORIES = [
  { key: 'brilliant', label: 'Brilliant (!!)', colorClass: 'text-[#26c6da] font-extrabold' },
  { key: 'best', label: 'Best Move (!)', colorClass: 'text-emerald-500 font-bold' },
  { key: 'excellent', label: 'Excellent (★)', colorClass: 'text-[#66bb6a] font-bold' },
  { key: 'good', label: 'Good Move (!)', colorClass: 'text-emerald-600 font-medium' },
  { key: 'book', label: 'Book Move (📖)', colorClass: 'text-[#8b5a2b]' },
  { key: 'only_move', label: 'Only Move (□)', colorClass: 'text-slate-400 font-semibold' },
  { key: 'unclear', label: 'Unclear Position (∞)', colorClass: 'text-[#78909c]' },
  { key: 'interesting', label: 'Interesting (!?)', colorClass: 'text-[#ec407a]' },
  { key: 'dubious', label: 'Inaccuracy (?!)', colorClass: 'text-[#ab47bc]' },
  { key: 'mistake', label: 'Mistake (?)', colorClass: 'text-amber-500' },
  { key: 'blunder', label: 'Blunder (??)', colorClass: 'text-red-500 font-bold' },
];

// How many moves of each kind both sides played
export default function GameStatistics({ game }: { game: GradedGame }) {
  const { whiteStats, blackStats } = countQualities(game);

  return (
    <div className="mt-4 pt-4 border-t border-brand-hairline">
      <h3 className="text-xs font-mono font-bold text-brand-ink mb-3 uppercase tracking-wider select-none">
        Game Statistics
      </h3>
      <div className="grid grid-cols-3 gap-2 text-center text-xs font-mono items-center">
        <div className="text-left font-semibold text-brand-ink pl-1">White</div>
        <div className="text-brand-body text-[10px] uppercase">Category</div>
        <div className="text-right font-semibold text-brand-ink pr-1">Black</div>
        
        {CATEGORIES.map(({ key, label, colorClass }) => (
          <Fragment key={key}>
            <div className={`text-left pl-1 ${colorClass}`}>
              {whiteStats[key as keyof typeof whiteStats]}
            </div>
            <div className="text-brand-body text-[10px]">{label}</div>
            <div className={`text-right pr-1 ${colorClass}`}>
              {blackStats[key as keyof typeof blackStats]}
            </div>
          </Fragment>
        ))}
      </div>
    </div>
  );
}
