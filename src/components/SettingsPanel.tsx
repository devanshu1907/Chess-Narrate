import { motion } from 'framer-motion';
import { PERSONALITIES, type Personality } from '../data/narratorLines';
import type { useLook } from '../lib/look';
import LookPicker from './LookPicker';

interface Props {
  look: ReturnType<typeof useLook>;
  personality: Personality;
  apiKey: string; // the visitor's own, for Gemini
  useGemini: boolean;
  ttsStatus: 'idle' | 'success' | 'error'; // how Gemini's voice did last time
  ttsErrorMessage: string;
  onPersonality: (personality: Personality) => void;
  onApiKey: (key: string) => void;
  onUseGemini: (isOn: boolean) => void;
}

// The board, the pieces, the narrator and the Gemini key
export default function SettingsPanel({ look, personality, apiKey, useGemini, ttsStatus, ttsErrorMessage, onPersonality, onApiKey, onUseGemini }: Props) {
  return (
    <div className="border border-brand-hairline bg-brand-canvas-soft2 rounded-md p-4 mt-8 mb-4 flex flex-col gap-4 animate-fadeIn">
      <h3 className="text-xs font-mono font-bold text-brand-ink border-b border-brand-hairline pb-1.5 select-none">
        Settings
      </h3>

      <LookPicker look={look} />
      
      {/* Personality selection */}
      <div className="flex flex-col gap-1.5">
        <span className="text-[11px] font-mono text-brand-body select-none">Narrator Personality</span>
        <div className="grid grid-cols-2 gap-1.5">
          {PERSONALITIES.map((p) => (
            <button
              key={p}
              onClick={() => onPersonality(p)}
              className={`relative px-3 py-1.5 rounded-sm text-xs font-mono capitalize border transition-colors duration-200 select-none ${
                personality === p
                  ? 'border-brand-accent text-brand-accent font-semibold shadow-xs'
                  : 'border-brand-hairline hover:bg-brand-canvas hover:border-brand-hairline-strong text-brand-body'
              }`}
            >
              {personality === p && (
                <motion.div
                  layoutId="active-personality-pill"
                  className="absolute inset-0 bg-brand-accent/5 rounded-sm pointer-events-none"
                  transition={{ type: 'spring', stiffness: 350, damping: 28 }}
                />
              )}
              <span className="relative z-10">{p}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Gemini Key Config */}
      <div className="flex flex-col gap-2 pt-2 border-t border-brand-hairline">
        <div className="flex justify-between items-center select-none">
          <span className="text-[11px] font-mono text-brand-body">Use Gemini API</span>
          <input 
            type="checkbox"
            checked={useGemini}
            onChange={(e) => onUseGemini(e.target.checked)}
            disabled={!apiKey.trim()}
            className="rounded-xs border-brand-hairline accent-brand-accent w-3.5 h-3.5 disabled:opacity-40"
          />
        </div>
        <div className="flex flex-col gap-1">
          <label htmlFor="gemini-key" className="text-[9px] font-mono text-brand-body select-none">
            Insert Gemini API Key (saves locally in browser)
          </label>
          <input
            id="gemini-key"
            type="password"
            value={apiKey}
            onChange={(e) => onApiKey(e.target.value)}
            placeholder="AIzaSy..."
            className="w-full bg-brand-canvas border border-brand-hairline rounded-sm px-2.5 py-1 text-xs font-mono text-brand-ink focus-visible:ring-1 focus-visible:ring-brand-accent focus-visible:outline-hidden"
          />
          {ttsStatus === 'error' && (
            <span className="text-[9px] text-rose-400 font-mono mt-1 leading-normal select-none">
              ⚠️ Gemini TTS failed: {ttsErrorMessage} (Fell back to browser voice).
            </span>
          )}
          {ttsStatus === 'success' && (
            <span className="text-[9px] text-emerald-400 font-mono mt-1 select-none">
              ✨ Gemini TTS Active
            </span>
          )}
        </div>
      </div>
    </div>
  );
}
