import { Fragment } from 'react';
import { countQualities } from '../lib/gameMoves';
import type { GradedGame } from '../lib/grade';
import { RATINGS, type Rating } from '../lib/quality';
import QualityIcon from './QualityIcon';

const GROUPS: Rating[][] = [
  ['brilliant', 'only_move', 'best'],
  ['excellent', 'good', 'book'],
  ['interesting', 'dubious', 'mistake', 'blunder'],
];

// How many moves of each kind both sides played
export default function GameStatistics({ game }: { game: GradedGame }) {
  const { whiteStats, blackStats } = countQualities(game);
  const count = (stats: typeof whiteStats, rating: Rating) => stats[rating] + (rating === 'excellent' ? stats.unclear : 0);
  const number = (value: number) => (
    <span className={`text-center tabular-nums ${value > 0 ? 'font-semibold text-brand-ink' : 'text-brand-mute'}`}>{value}</span>
  );

  return (
    <div className="mt-4 pt-4 border-t border-brand-hairline">
      <div className="grid grid-cols-[1fr_3rem_1.5rem_3rem] items-center gap-y-2 text-sm">
        <h3 className="font-semibold text-brand-ink">Game Statistics</h3>
        <span className="text-center text-xs text-brand-body">White</span>
        <span />
        <span className="text-center text-xs text-brand-body">Black</span>

        {GROUPS.map((ratings) => (
          <Fragment key={ratings[0]}>
            <div className="col-span-4 border-t border-brand-hairline" />
            {ratings.map((rating) => (
              <Fragment key={rating}>
                <span className="text-brand-body">{RATINGS[rating].label}</span>
                {number(count(whiteStats, rating))}
                <span aria-hidden="true" className="justify-self-center"><QualityIcon quality={rating} className="w-5 h-5" /></span>
                {number(count(blackStats, rating))}
              </Fragment>
            ))}
          </Fragment>
        ))}
      </div>
    </div>
  );
}
