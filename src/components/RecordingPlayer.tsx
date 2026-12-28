import { useEffect, useRef, useState } from 'react';
import { Chessboard } from 'react-chessboard';
import type { useLook } from '../lib/look';
import type { MoveItem } from '../lib/moves';
import type { Side } from '../lib/pgn';
import { arrowsOf, formatTime, stepAt, type Step } from '../lib/recording';

interface Props {
  sound: Blob;
  startFen: string;
  moves: MoveItem[];
  steps: Step[];
  length: number; // milliseconds. Browsers often don't know it for a sound that was just recorded.
  side: Side;
  look: ReturnType<typeof useLook>;
}

// The voice leads and the board follows it, so they can't drift apart, also after a pause or a slow connection
export default function RecordingPlayer({ sound, startFen, moves, steps, length, side, look }: Props) {
  const audioRef = useRef<HTMLAudioElement>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [time, setTime] = useState(0);
  const [hasFailed, setHasFailed] = useState(false);

  useEffect(() => {
    const url = URL.createObjectURL(sound);
    audioRef.current!.src = url;
    setTime(0);
    setHasFailed(false);
    return () => URL.revokeObjectURL(url);
  }, [sound]);

  useEffect(() => {
    if (!isPlaying) return;
    const timer = setInterval(() => setTime(audioRef.current!.currentTime * 1000), 40);
    return () => clearInterval(timer);
  }, [isPlaying]);

  const step = stepAt(steps, time);
  const last = moves[step[1] - 1];
  const toggle = () => {
    const audio = audioRef.current!;
    if (isPlaying) audio.pause();
    else audio.play().catch((error: Error) => { if (error.name !== 'AbortError') setHasFailed(true); });
  };

  return (
    <div className="flex flex-col gap-3">
      <div className="w-full aspect-square sm:rounded-md overflow-hidden">
        <Chessboard
          options={{
            id: 'recording',
            position: last?.fen ?? startFen,
            boardOrientation: side,
            allowDragging: false,
            allowDrawingArrows: false,
            squareStyles: last ? {
              [last.from]: { backgroundColor: 'rgba(0, 112, 243, 0.18)' },
              [last.to]: { backgroundColor: 'rgba(0, 112, 243, 0.32)' },
            } : {},
            arrows: arrowsOf(step, look.arrow),
            ...look.boardOptions,
          }}
        />
      </div>
      <audio
        ref={audioRef}
        preload="auto"
        onPlay={() => setIsPlaying(true)}
        onPause={() => setIsPlaying(false)}
        onEnded={() => setIsPlaying(false)}
        onError={() => setHasFailed(true)}
      />
      <div className="flex items-center gap-3 max-sm:px-3">
        <button
          onClick={toggle}
          className="min-h-11 min-w-24 px-5 rounded-pill text-sm font-semibold bg-brand-primary text-brand-on-primary hover:opacity-90 cursor-pointer focus-visible:ring-2 focus-visible:ring-brand-accent focus-visible:outline-hidden"
        >
          {isPlaying ? 'Pause' : 'Play'}
        </button>
        <input
          type="range"
          aria-label="Place in the recording"
          aria-valuetext={formatTime(time)}
          min={0}
          max={length}
          step={100}
          value={Math.min(time, length)}
          onChange={(event) => {
            audioRef.current!.currentTime = Number(event.target.value) / 1000;
            setTime(Number(event.target.value));
          }}
          className="flex-1 min-w-0 h-11 accent-brand-accent cursor-pointer"
        />
        <span className="font-mono text-sm text-brand-body">{formatTime(Math.min(time, length))} / {formatTime(length)}</span>
      </div>
      {hasFailed && <p role="alert" className="text-sm text-brand-danger max-sm:px-3">This browser can't play the sound. Update it, or try another one.</p>}
    </div>
  );
}
