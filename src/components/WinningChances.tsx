import { useEffect, useRef } from 'react';
import { animate } from 'animejs';
import { motion } from 'framer-motion';
import { turningPoint } from '../lib/beats';
import { isWhiteMoveIn, labelIn, moveNumberIn } from '../lib/gameMoves';
import { gradeMove, winChance, type GradedGame } from '../lib/grade';

interface Props {
  game: GradedGame; // with at least one move
  current: number; // the move on the board, or -1 for the start
  onJump: (index: number) => void;
}

const width = 500;
const height = 120;
const padding = 15;

// The graph shows White's winning chances: the top edge is a win for White, the bottom one for Black.
// There is a mark on the move that changed the game.
export default function WinningChances({ game, current, onJump }: Props) {
  const { startFen, moves, evalCache } = game;
  const pathRef = useRef<SVGPathElement>(null);
  const points = [startFen, ...moves.map(m => m.fen)].map((fen, i) => {
    const score = evalCache[fen];
    const chance = score === undefined ? null : winChance(score);
    return {
      index: i - 1,
      chance,
      x: padding + i * ((width - padding * 2) / Math.max(1, moves.length)),
      y: padding + (1 - (chance ?? 50) / 100) * (height - padding * 2), // level until it has a score
    };
  });
  const pathD = points.map((pt, i) => `${i === 0 ? 'M' : 'L'} ${pt.x} ${pt.y}`).join(' ');

  // Slide the line to its new scores. Only this effect sets the path, and a newer score stops the slide in progress,
  // so the line always ends on its dots. With a different number of moves there is nothing to slide between.
  useEffect(() => {
    const path = pathRef.current;
    if (!path) return;
    const shown = path.getAttribute('d') ?? '';
    if (shown.split('L').length !== pathD.split('L').length) {
      path.setAttribute('d', pathD);
      return;
    }
    const slide = animate(path, { d: [shown, pathD], ease: 'outQuad', duration: 350 });
    return () => { slide.cancel(); };
  }, [pathD]);

  const worst = turningPoint(game);
  const turning = worst && { ...points[worst.index + 1], quality: gradeMove(worst.index, game)! };
  const turningPercent = turning ? (turning.x / width) * 100 : 0;

  return (
    <div className="mt-4 bg-brand-canvas border border-brand-hairline rounded-md p-4 shadow-lvl2 w-full max-w-[500px]">
      <div className="text-xs font-mono font-bold text-brand-ink mb-3 flex justify-between items-center select-none">
        <span>Winning Chances</span>
        <span className="text-[10px] text-brand-body font-normal">Click point to jump to move</span>
      </div>
      {turning && (
        <button
          onClick={() => onJump(turning.index)}
          // Shifted by as much as it is moved along, so it covers the line below it and never leaves the box
          style={{ left: `${turningPercent}%`, transform: `translateX(-${turningPercent}%)` }}
          className="relative flex items-center gap-1.5 h-7 max-sm:h-11 px-2 rounded-sm border border-brand-hairline-strong bg-brand-canvas hover:bg-brand-canvas-soft2 text-[11px] font-mono text-brand-ink whitespace-nowrap cursor-pointer focus-visible:ring-2 focus-visible:ring-brand-accent focus-visible:outline-hidden"
        >
          <span aria-hidden="true" className={`w-4 h-4 rounded-full flex items-center justify-center text-[8px] font-bold text-white ${turning.quality.badgeColor}`}>
            {turning.quality.icon}
          </span>
          Turning point: {labelIn(game, turning.index)}
        </button>
      )}
      <div className="relative w-full">
        <svg className="block w-full h-auto overflow-visible" viewBox={`0 0 ${width} ${height}`}>
          {/* Midline (even chances) */}
          <line 
            x1={padding} 
            y1={height / 2} 
            x2={width - padding} 
            y2={height / 2} 
            stroke="var(--color-brand-hairline-strong)" 
            strokeDasharray="2 3"
            strokeWidth="1"
            opacity="0.4"
          />
          
          {/* Advantage labels */}
          <text x={padding + 5} y={padding + 8} className="text-[8px] font-mono fill-brand-body" opacity="0.6">White wins</text>
          <text x={padding + 5} y={height - padding + 5} className="text-[8px] font-mono fill-brand-body" opacity="0.6">Black wins</text>
          
          {/* Main Line path (Animated via Anime.js) */}
          {pathD && (
            <path 
              ref={pathRef}
              fill="none" 
              stroke="var(--color-brand-accent)" 
              strokeWidth="2.5" 
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          )}
          
          {/* Turning point: a line down from its label, and a ring around its dot */}
          {turning && (
            <g data-turning-point stroke="var(--color-brand-ink)" fill="none" pointerEvents="none">
              <line x1={turning.x} y1={0} x2={turning.x} y2={turning.y - 9} strokeWidth="1.5" />
              <circle cx={turning.x} cy={turning.y} r={9} strokeWidth="1.5" />
            </g>
          )}

          {/* Clickable node points */}
          {points.map((pt, i) => {
            const isActive = current === pt.index;
            return (
              <g key={i} className="group cursor-pointer" onClick={() => onJump(pt.index)}>
                {isActive ? (
                  <motion.circle 
                    cx={pt.x} 
                    cy={pt.y} 
                    initial={{ r: 3.5 }}
                    animate={{ r: [3.5, 6.5, 5.5] }}
                    transition={{ type: 'spring', stiffness: 300, damping: 15 }}
                    fill="var(--color-brand-accent)" 
                    stroke="var(--color-brand-accent)" 
                    strokeWidth={2}
                  />
                ) : (
                  <circle 
                    cx={pt.x} 
                    cy={pt.y} 
                    r={3.5} 
                    fill="var(--color-brand-canvas)" 
                    stroke="var(--color-brand-accent)" 
                    strokeWidth={1.5}
                    className="transition-all hover:scale-150 duration-150"
                  />
                )}
                <title>
                  {pt.index === -1 ? 'Start' : `Move ${moveNumberIn(game, pt.index)} ${isWhiteMoveIn(game, pt.index) ? 'White' : 'Black'}`} ({pt.chance === null ? 'no score yet' : `White ${Math.round(pt.chance)}%`})
                </title>
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
}
