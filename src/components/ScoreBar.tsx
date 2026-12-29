import { motion } from 'framer-motion';

// Calculate height and stats for the evaluation bar
const getEvaluationBarStats = (scoreVal: number | undefined) => {
  if (scoreVal === undefined) {
    return {
      percent: 50,
      displayEval: '...'
    };
  }

  // Centipawn to pawns. Cap at +/- 8 pawns
  let pawnScore = scoreVal / 100;
  
  // Check if score represents mate
  const isMateVal = Math.abs(scoreVal) >= 8000;
  let displayEval = '';
  
  if (isMateVal) {
    const movesToMate = Math.round((10000 - Math.abs(scoreVal)) / 100);
    displayEval = `M${movesToMate}`;
    pawnScore = scoreVal > 0 ? 8 : -8;
  } else {
    displayEval = pawnScore > 0 ? `+${pawnScore.toFixed(1)}` : pawnScore.toFixed(1);
  }

  // Map -8 to +8 pawns onto 5% to 95% evaluation bar height
  let percent = 50 + (pawnScore / 8) * 45;
  percent = Math.max(5, Math.min(95, percent));

  return {
    percent,
    displayEval
  };
};

// Fixed colours, because white always means White in both themes. On phones it lies flat above the board.
export default function ScoreBar({ scoreVal }: { scoreVal: number | undefined }) { // centipawns, positive when White is better
  const { percent, displayEval } = getEvaluationBarStats(scoreVal);

  return (
    <div className="max-sm:h-3 sm:w-5 md:w-6 shrink-0 relative sm:rounded-md bg-[#262626] sm:border border-brand-hairline overflow-hidden select-none shadow-lvl1">
      {/* White advantage fill: grows up from the bottom, or from the left on phones */}
      <motion.div 
        className="absolute bottom-0 left-0 bg-[#f4f4f4] max-sm:h-full max-sm:w-(--white-share) sm:w-full sm:h-(--white-share)"
        initial={false}
        animate={{ '--white-share': `${percent}%` } as any}
        transition={{ type: 'spring', stiffness: 85, damping: 16 }}
      />
      {/* Numeric Evaluation text overlay */}
      <div className="absolute max-sm:left-2 max-sm:inset-y-0 max-sm:leading-3 sm:inset-x-0 sm:top-3 text-center text-[9px] font-mono font-bold z-10 mix-blend-difference text-[#f4f4f4] select-none">
        {displayEval}
      </div>
      
      {/* Soft division line at the halfway mark */}
      <div className="absolute max-sm:inset-y-0 max-sm:left-1/2 max-sm:w-px sm:inset-x-0 sm:top-1/2 sm:h-px bg-brand-hairline-strong/40 z-5" />
    </div>
  );
}
