import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import type { Personality } from '../data/narratorLines';
import type { gradeMove } from '../lib/grade';
import QualityIcon from './QualityIcon';

interface Props {
  className: string; // the page has one for phones and one for larger screens
  personality: Personality;
  text: string;
  verdict: ReturnType<typeof gradeMove>; // on the move on the board. Null shows none.
  isSpeaking: boolean;
  autoSpeak: boolean;
  onAutoSpeak: (isOn: boolean) => void;
  onSpeak: (text: string) => void;
  onStop: () => void;
}

// Types the text out. It counts the letters by itself, so a new letter redraws only this and not the board.
function TypedText({ text }: { text: string }) {
  const [length, setLength] = useState(0);
  const isDone = length >= text.length;
  useEffect(() => {
    if (isDone) return;
    const interval = setInterval(() => setLength((typed) => typed + 1), 15);
    return () => clearInterval(interval);
  }, [isDone]);
  return text.slice(0, length);
}

export default function NarratorBox({ className, personality, text, verdict, isSpeaking, autoSpeak, onAutoSpeak, onSpeak, onStop }: Props) {
  return (
    <div className={`bg-brand-canvas border border-brand-hairline rounded-md p-5 sm:p-6 shadow-lvl3 relative overflow-hidden flex flex-col gap-4 w-full ${className}`}>
      {/* Header */}
      <div className="flex justify-between items-center border-b border-brand-hairline pb-3 select-none">
        <div className="flex items-center gap-2">
          <div className="relative flex h-2 w-2">
            <span className={`absolute inline-flex h-full w-full rounded-full opacity-75 ${isSpeaking ? 'animate-ping bg-emerald-400' : 'bg-brand-accent'}`}></span>
            <span className={`relative inline-flex rounded-full h-2 w-2 ${isSpeaking ? 'bg-emerald-500' : 'bg-brand-accent'}`}></span>
          </div>
          <h2 className="text-sm text-brand-ink font-semibold">
            Narrator Panel
          </h2>
        </div>
        
        {/* Audio narration toggle */}
        <div className="flex items-center gap-2">
          <label className="text-[11px] font-mono text-brand-body cursor-pointer flex items-center gap-1 select-none">
            <input 
              type="checkbox" 
              checked={autoSpeak} 
              onChange={(e) => onAutoSpeak(e.target.checked)} 
              className="rounded-xs border-brand-hairline accent-brand-primary w-3.5 h-3.5"
            />
            Auto-Speak
          </label>

          <button
            onClick={() => {
              if (isSpeaking) {
                onStop();
              } else {
                onSpeak(text);
              }
            }}
            className={`p-1.5 rounded-sm border transition-colors focus-visible:ring-1 focus-visible:ring-brand-accent ${
              isSpeaking 
                ? 'border-emerald-500/30 text-emerald-500 bg-emerald-500/10' 
                : 'border-brand-hairline text-brand-ink hover:bg-brand-canvas-soft2'
            }`}
            title="Speak Narration"
            aria-label="Toggle narration speech"
          >
            {isSpeaking ? (
              <svg aria-hidden="true" className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15.536 8.464a5 5 0 010 7.072m2.828-9.9a9 9 0 010 12.728M5.586 15H4a1 1 0 01-1-1v-4a1 1 0 011-1h1.586l4.707-4.707C10.923 3.663 12 4.109 12 5v14c0 .891-1.077 1.337-1.707.707L5.586 15z"></path>
              </svg>
            ) : (
              <svg aria-hidden="true" className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M5.586 15H4a1 1 0 01-1-1v-4a1 1 0 011-1h1.586l4.707-4.707C10.923 3.663 12 4.109 12 5v14c0 .891-1.077 1.337-1.707.707L5.586 15z" />
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M17 14l2-2m0 0l2-2m-2 2l-2-2m2 2l2 2" />
              </svg>
            )}
          </button>
        </div>
      </div>

      {/* Narration critique display */}
      <div className="min-h-[120px] sm:min-h-[96px] flex items-start gap-3">
        {/* Avatar icon */}
        <div className="w-10 h-10 rounded-sm bg-brand-primary border border-brand-hairline flex items-center justify-center shrink-0 text-brand-on-primary shadow-inner select-none font-bold uppercase">
          {personality.charAt(0)}
        </div>

        {/* Typewritten comment text */}
        <div className="flex-grow">
          <AnimatePresence mode="wait">
            <motion.div
              key={text}
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.15 }}
            >
              <p className="text-sm text-brand-ink leading-relaxed font-sans min-h-[80px] sm:min-h-[56px]">
                <TypedText text={text} />
                <span className="inline-block w-1.5 h-3 bg-brand-accent ml-0.5 animate-pulse" />
              </p>
            </motion.div>
          </AnimatePresence>
          
          {/* Dynamic move rating sub-label */}
          {verdict && (
            <div className="mt-2 text-xs font-mono flex items-center gap-1.5 select-none">
              <QualityIcon quality={verdict.quality} />
              <span className="font-semibold text-brand-ink">
                {verdict.label}
              </span>
              <span className="text-brand-body">
                (Eval change: {verdict.change > 0 ? '+' : ''}
                {verdict.change.toFixed(2)})
              </span>
            </div>
          )}
        </div>
      </div>

      {/* Soundwave animation when playing audio */}
      {isSpeaking && (
        <div className="flex justify-center items-end gap-[3px] h-6 bg-emerald-500/10 border border-emerald-500/20 rounded-sm p-1">
          <span className="w-[3px] h-3 bg-emerald-500 rounded-pill animate-bounce" style={{ animationDelay: '0.1s' }} />
          <span className="w-[3px] h-5 bg-emerald-400 rounded-pill animate-bounce" style={{ animationDelay: '0.2s' }} />
          <span className="w-[3px] h-2 bg-emerald-500 rounded-pill animate-bounce" style={{ animationDelay: '0.3s' }} />
          <span className="w-[3px] h-4 bg-emerald-400 rounded-pill animate-bounce" style={{ animationDelay: '0.4s' }} />
          <span className="w-[3px] h-1 bg-emerald-500 rounded-pill animate-bounce" style={{ animationDelay: '0.5s' }} />
        </div>
      )}
    </div>
  );
}
