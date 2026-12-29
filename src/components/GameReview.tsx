import { gameAccuracy } from '../lib/accuracy';
import { turningPoint as findTurningPoint } from '../lib/beats';
import { countQualities, isWhiteMoveIn, labelIn } from '../lib/gameMoves';
import { askGemini } from '../lib/gemini';
import { gradeMove, type GradedGame, type GradedMove } from '../lib/grade';
import type { Personality } from '../data/narratorLines';

interface Props {
  game: GradedGame;
  movesText: string; // like "1. e4 e5 2. Nf3"
  current: number; // the move on the board, or -1 for the start
  personality: Personality;
  apiKey: string; // for Gemini. Empty if the visitor doesn't use it.
  text: string; // the written review. It lives with the board, so it is still there after a look at the moves.
  isGeneratingReview: boolean;
  isRefining: boolean; // the scores can still change
  onText: (text: string) => void;
  setIsGeneratingReview: (isGenerating: boolean) => void;
  onSpeak: (text: string) => void;
  onOpenMove: (index: number, fen: string) => void;
}

// The error that gave up the most winning chances
const getTurningPoint = (game: GradedGame) => {
  const worst = findTurningPoint(game);
  if (!worst) return { idx: -1, player: '', drop: 0 };
  return { idx: worst.index, player: isWhiteMoveIn(game, worst.index) ? 'White' : 'Black', drop: worst.lost };
};

// Offline local fallback report card summary builder
const generateLocalReportCard = (
  game: GradedGame,
  whiteAccuracy: string,
  blackAccuracy: string,
  personality: string
) => {
  const turningPoint = getTurningPoint(game);
  let turningText = '';
  if (turningPoint.idx !== -1) {
    const moveStr = labelIn(game, turningPoint.idx);
    turningText = `The critical turning point was on move ${moveStr}, where ${turningPoint.player}'s winning chances fell by ${Math.round(turningPoint.drop)} points out of 100.`;
  }

  let intro = '';
  let comparison = '';
  let advice = '';

  if (personality === 'pirate') {
    intro = `Ahoy! A fine battle on the high seas! White fought with an accuracy of ${whiteAccuracy}, while Black sailed with ${blackAccuracy}.`;
    if (turningText) {
      comparison = ` Shiver me timbers! ${turningText} This is where the crew walked the plank!`;
    }
    advice = ` Keep yer eyes on the horizon and guard yer treasure next time, ye scallywags!`;
  } else if (personality === 'sarcastic') {
    intro = `Well, that was certainly a game of chess. White played with ${whiteAccuracy} accuracy, and Black managed ${blackAccuracy}.`;
    if (turningText) {
      comparison = ` ${turningText} Stockfish wept. A truly historic donation of material.`;
    } else {
      comparison = ` Surprisingly, neither side blundered into oblivion. A miracle.`;
    }
    advice = ` Perhaps both of you should practice against a brick wall. It might make fewer mistakes.`;
  } else if (personality === 'grandmaster') {
    intro = `The match concluded with White showing an accuracy of ${whiteAccuracy}, compared to Black's ${blackAccuracy}.`;
    if (turningText) {
      comparison = ` Positional balance collapsed under pressure. ${turningText} This tactical error determined the outcome.`;
    }
    advice = ` Refine your opening setups and focus on calculating forcing lines.`;
  } else {
    intro = `What a fantastic game! White's accuracy was ${whiteAccuracy}, and Black's was ${blackAccuracy}.`;
    if (turningText) {
      comparison = ` ${turningText} Don't worry, mistakes are the best way to learn!`;
    }
    advice = ` Focus on keeping your pieces defended and look out for forks. Keep practicing!`;
  }

  return `${intro}${comparison}${advice}`;
};

// Both sides' accuracy, a written summary and the moves that mattered
export default function GameReview({
  game, movesText, current, personality, apiKey, text, isGeneratingReview, isRefining, onText, setIsGeneratingReview, onSpeak, onOpenMove,
}: Props) {
  const { moves, startFen, evalCache } = game;
  const { whiteStats, blackStats } = countQualities(game);
  const accuracy = gameAccuracy([startFen, ...moves.map(m => m.fen)], evalCache);
  // A side that never moved has no accuracy
  const whiteAccuracy = accuracy.white === null ? 'n/a' : `${accuracy.white}%`;
  const blackAccuracy = accuracy.black === null ? 'n/a' : `${accuracy.black}%`;

  // Filter key moments (Brilliants, Blunders, Mistakes)
  const keyMoments: { idx: number; move: GradedMove; qualityInfo: any }[] = [];
  moves.forEach((move, idx) => {
    const qualityInfo = gradeMove(idx, game);
    if (qualityInfo && (qualityInfo.quality === 'brilliant' || qualityInfo.quality === 'blunder' || qualityInfo.quality === 'mistake')) {
      keyMoments.push({ idx, move, qualityInfo });
    }
  });

  const handleGenerateReview = async () => {
    setIsGeneratingReview(true);
    try {
      let review = '';
      if (apiKey) {
        const turningPoint = getTurningPoint(game);
        let turningPointText = '';
        if (turningPoint.idx !== -1) {
          const moveStr = labelIn(game, turningPoint.idx);
          turningPointText = `The critical turning point occurred on move ${moveStr} when ${turningPoint.player} made an error that cut their winning chances by ${Math.round(turningPoint.drop)} points out of 100.`;
        }

        const prompt = `You are a professional, witty chess coach and analyst. Write a post-game "report card" summary for this chess match in the voice of a ${personality} chess commentator.
Here are the game details:
Moves played: ${movesText}
White Accuracy: ${whiteAccuracy}
Black Accuracy: ${blackAccuracy}
White Move Breakdown: Brilliants: ${whiteStats.brilliant}, Bests: ${whiteStats.best}, Excellents: ${whiteStats.excellent}, Goods: ${whiteStats.good}, Books: ${whiteStats.book}, Mistakes: ${whiteStats.mistake}, Blunders: ${whiteStats.blunder}
Black Move Breakdown: Brilliants: ${blackStats.brilliant}, Bests: ${blackStats.best}, Excellents: ${blackStats.excellent}, Goods: ${blackStats.good}, Books: ${blackStats.book}, Mistakes: ${blackStats.mistake}, Blunders: ${blackStats.blunder}
${turningPointText}

Please write a cohesive, engaging summary paragraph of about 80-120 words. Focus on the overall narrative of the game, how the players started, the critical turning point, and what they need to work on. Speak directly to the players or the reader. Keep the tone highly customized to your ${personality} personality (e.g. dry sarcastic jabs for sarcastic, pirate lingo for pirate, supportive advice for supportive, and strict academic positional analysis for grandmaster). Do not include FEN coordinates or raw score change numbers.`;

        review = await askGemini(prompt, apiKey, 1000);
      } else {
        review = generateLocalReportCard(game, whiteAccuracy, blackAccuracy, personality);
      }
      onText(review);
    } catch (err: any) {
      console.error("Game Review API Error:", err);
      const fallback = generateLocalReportCard(game, whiteAccuracy, blackAccuracy, personality);
      onText(`[Gemini Error: ${err.message}]. Fallback:\n\n${fallback}`);
    } finally {
      setIsGeneratingReview(false);
    }
  };

  return (
    <div className="flex flex-col gap-5 flex-grow animate-fadeIn">
      {/* 1. Accuracy Panels */}
      <div className="grid grid-cols-2 gap-4">
        <div className="border border-brand-hairline rounded-md p-4 bg-brand-canvas shadow-lvl2 text-center flex flex-col gap-1">
          <span className="text-[10px] font-mono uppercase text-brand-body">White Accuracy</span>
          <span className="text-3xl font-sans font-semibold text-brand-ink">{whiteAccuracy}</span>
        </div>

        <div className="border border-brand-hairline rounded-md p-4 bg-brand-canvas shadow-lvl2 text-center flex flex-col gap-1">
          <span className="text-[10px] font-mono uppercase text-brand-body">Black Accuracy</span>
          <span className="text-3xl font-sans font-semibold text-brand-ink">{blackAccuracy}</span>
        </div>
      </div>

      {/* 2. AI Coach Review Summary */}
      <div className="border border-brand-hairline rounded-md p-4 bg-brand-canvas-soft2 flex flex-col gap-3">
        <div className="flex justify-between items-center select-none">
          <h3 className="text-xs font-mono font-bold uppercase tracking-wider text-brand-ink">
            AI Coach Report Card
          </h3>
          {text && (
            <button
              onClick={() => onSpeak(text)}
              className="p-1.5 rounded-sm border border-brand-hairline bg-brand-canvas hover:bg-brand-canvas-soft2 text-brand-body hover:text-brand-ink transition-colors cursor-pointer"
              title="Listen to summary"
              aria-label="Listen to report card summary"
            >
              <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
                <path strokeLinecap="round" strokeLinejoin="round" d="M19.114 5.636a9 9 0 010 12.728M16.463 8.288a5.25 5.25 0 010 7.424M6.75 8.25l4.72-4.72a.75.75 0 011.28.53v15.88a.75.75 0 01-1.28.53l-4.72-4.72H4.51c-.88 0-1.704-.507-1.938-1.354A9.01 9.01 0 012.25 12c0-.83.112-1.633.322-2.396C2.806 8.756 3.63 8.25 4.51 8.25H6.75z"></path>
              </svg>
            </button>
          )}
        </div>

        {text ? (
          <p className="text-xs font-sans text-brand-body leading-relaxed whitespace-pre-line animate-fadeIn">
            {text}
          </p>
        ) : (
          <div className="py-4 text-center">
            <p className="text-xs text-brand-body mb-3">
              Get a personalized tactical breakdown of your match.
            </p>
            <button
              onClick={handleGenerateReview}
              disabled={isGeneratingReview || isRefining} // the accuracy can still move a lot until the deep pass ends
              className="px-4 py-2 rounded-pill text-xs font-semibold bg-brand-primary text-brand-on-primary hover:opacity-90 disabled:opacity-50 transition-all cursor-pointer shadow-lvl2"
            >
              {isGeneratingReview ? 'Analyzing Game Narrative...' : isRefining ? 'Checking the scores...' : 'Generate Game Review'}
            </button>
          </div>
        )}
      </div>

      {/* 3. Key Moments Navigation */}
      <div className="flex-grow">
        <h3 className="text-xs font-mono font-bold uppercase tracking-wider text-brand-ink mb-3 select-none">
          Key Moments ({keyMoments.length})
        </h3>
        {keyMoments.length > 0 ? (
          <div className="flex flex-wrap gap-2 max-h-[160px] overflow-y-auto pr-1">
            {keyMoments.map(({ idx, move, qualityInfo }) => {
              const isSelected = idx === current;
              return (
                <button
                  key={idx}
                  onClick={() => onOpenMove(idx, move.fen)}
                  className={`px-2.5 py-1.5 rounded-sm text-xs font-mono transition-all border flex items-center gap-1.5 cursor-pointer shadow-lvl1 hover:shadow-lvl2 ${
                    isSelected
                      ? 'border-brand-accent bg-brand-accent/5 text-brand-ink ring-1 ring-brand-accent'
                      : 'border-brand-hairline bg-brand-canvas text-brand-body hover:text-brand-ink'
                  }`}
                >
                  <span>{qualityInfo.icon}</span>
                  <span className="font-semibold text-brand-ink">
                    {labelIn(game, idx)}
                  </span>
                  <span className={`text-[10px] lowercase ${qualityInfo.colorClass}`}>
                    ({qualityInfo.label})
                  </span>
                </button>
              );
            })}
          </div>
        ) : (
          <p className="text-xs font-mono text-brand-mute italic py-2">
            No major blunders or mistakes detected. An exceptionally clean game!
          </p>
        )}
      </div>
    </div>
  );
}
