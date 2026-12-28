import { useEffect, useMemo, useRef, useState } from 'react';
import type { BeatGame } from '../lib/beats';
import { setVoiceStyle } from '../lib/cloudVoices';
import { commentate } from '../lib/commentary';
import type { Memories } from '../lib/memory';
import { sideName, type GameDetails, type Side } from '../lib/pgn';
import { radioScript } from '../lib/radio';
import { makeRadioFile } from '../lib/radioFile';
import { playSound } from '../lib/sounds';
import type { Style } from '../lib/style';
import { hush, loadVoices, speak, unlockVoices } from '../lib/voices';

interface Props {
  game: BeatGame; // with every score already in it
  details: GameDetails | null;
  side: Side | null; // whose fans the commentators are
  style: Style; // how they tell it
  memories: Memories | null; // what they know from earlier games
  onClose: () => void;
}

const SKIP = 10; // seconds, for the buttons on headphones and lock screens
const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

// The game as a radio show. It is one audio file, so it goes on when the screen is off.
// Without our better voices there is no file, and the browser reads the script aloud while the page stays open.
export default function Radio({ game, details, side, style, memories, onClose }: Props) {
  const script = useMemo(() => radioScript(game, commentate(game, side, style, memories), details, style), [game, side, details, style, memories]);
  const isEnglish = style.language === 'en'; // the better voices speak nothing else
  const title = `${sideName('white', details)} v ${sideName('black', details)}`;

  const [done, setDone] = useState(0);
  const [show, setShow] = useState<{ url: string; chapters: number[] } | null>(null);
  const [hasNoFile, setHasNoFile] = useState(false);
  const [isReading, setIsReading] = useState(false);
  const [isMute, setIsMute] = useState(false); // the browser can't speak, so only the text is left
  const dialogRef = useRef<HTMLDialogElement>(null);
  const audioRef = useRef<HTMLAudioElement>(null);
  const runRef = useRef(0); // goes up when the reading stops, so an older run ends itself
  const nextRef = useRef(0); // the line to go on with

  useEffect(() => {
    const dialog = dialogRef.current!;
    dialog.showModal();
    const { overflow } = document.body.style;
    document.body.style.overflow = 'hidden';
    return () => {
      runRef.current++;
      hush();
      document.body.style.overflow = overflow;
      dialog.close();
    };
  }, []);

  useEffect(() => {
    if (!isEnglish) return setHasNoFile(true);
    setVoiceStyle(style.id);
    const stopper = new AbortController();
    let url = '';
    setDone(0);
    makeRadioFile(script, stopper.signal, setDone).then((made) => {
      if (stopper.signal.aborted) return;
      if (!made) return setHasNoFile(true);
      url = URL.createObjectURL(made.blob);
      setShow({ url, chapters: made.chapters });
    }).catch((error) => {
      if (stopper.signal.aborted) return;
      console.warn('Could not make the radio show:', error);
      setHasNoFile(true);
    });
    return () => {
      stopper.abort();
      if (url) URL.revokeObjectURL(url);
    };
  }, [script, isEnglish, style]);

  // The title and the buttons on the lock screen. "Next" and "previous" go from moment to moment.
  useEffect(() => {
    const session = navigator.mediaSession;
    if (!show || !session) return;
    session.metadata = new MediaMetadata({
      title,
      artist: 'ChessNarrate radio',
      artwork: [192, 512].map((size) => ({ src: `/web-app-manifest-${size}x${size}.png`, sizes: `${size}x${size}`, type: 'image/png' })),
    });
    const audio = audioRef.current!;
    const goTo = (time: number) => { audio.currentTime = Math.max(0, Math.min(audio.duration || 0, time)); };
    const { chapters } = show;
    const actions: [MediaSessionAction, MediaSessionActionHandler][] = [
      ['play', () => { audio.play().catch(() => {}); }],
      ['pause', () => audio.pause()],
      ['seekbackward', ({ seekOffset }) => goTo(audio.currentTime - (seekOffset ?? SKIP))],
      ['seekforward', ({ seekOffset }) => goTo(audio.currentTime + (seekOffset ?? SKIP))],
      ['seekto', ({ seekTime }) => goTo(seekTime ?? audio.currentTime)],
      // Early in a moment, "previous" means the one before it, as in a music player
      ['previoustrack', () => goTo(chapters.findLast((start) => start < audio.currentTime - 3) ?? 0)],
      ['nexttrack', () => goTo(chapters.find((start) => start > audio.currentTime + 0.1) ?? audio.duration)],
    ];
    const set = (action: MediaSessionAction, handler: MediaSessionActionHandler | null) => {
      try {
        session.setActionHandler(action, handler);
      } catch {
        // This browser doesn't have that button
      }
    };
    actions.forEach(([action, handler]) => set(action, handler));
    return () => {
      actions.forEach(([action]) => set(action, null));
      session.metadata = null;
    };
  }, [show, title]);

  const stopReading = () => {
    runRef.current++;
    hush();
    setIsReading(false);
  };

  const read = async () => {
    unlockVoices();
    const run = ++runRef.current;
    setIsReading(true);
    setIsMute(false);
    const voices = await loadVoices(style.language);
    if (nextRef.current >= script.length) nextRef.current = 0;
    for (; nextRef.current < script.length; nextRef.current++) {
      const { who, text, pause, knock } = script[nextRef.current];
      if (run !== runRef.current) return;
      if (knock) {
        playSound(knock);
        await wait(400);
        if (run !== runRef.current) return;
      }
      const wasSaid = !!voices && (await speak(text, voices[who]));
      if (run !== runRef.current) return;
      if (!wasSaid) {
        setIsMute(true);
        break;
      }
      await wait(pause);
    }
    if (run === runRef.current) setIsReading(false);
  };

  const button = 'min-h-11 px-5 inline-flex items-center rounded-pill text-sm font-semibold border cursor-pointer focus-visible:ring-2 focus-visible:ring-brand-accent focus-visible:outline-hidden';
  const main = `${button} border-brand-primary bg-brand-primary text-brand-on-primary hover:opacity-90`;
  const quiet = `${button} border-brand-hairline-strong hover:bg-brand-canvas-soft2`;

  return (
    <dialog
      ref={dialogRef}
      role="dialog" // spelled out, because the board behind looks for it before it takes a key press
      aria-label="Radio show of the game"
      className="fixed inset-0 m-0 w-screen h-dvh max-w-none max-h-none overflow-y-auto bg-brand-bg text-brand-ink"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
    >
      <div className="w-full max-w-[500px] mx-auto px-4 py-4 flex flex-col gap-5">
        <div className="flex items-center justify-between gap-3">
          <h2 className="min-w-0 truncate font-semibold">{title}</h2>
          <button onClick={onClose} className={quiet}>Close</button>
        </div>

        <p role="status">
          {show ? 'Your radio show is ready. Press play, and turn the screen off if you like.'
            : isMute ? "Your browser couldn't read this aloud. The whole script is below."
            : hasNoFile && !isEnglish ? 'The radio voices only speak English. Your browser can read the show aloud if it has a voice for this language, but only while this page stays open.'
            : hasNoFile ? "The radio voices aren't available right now. Your browser can read the show aloud, but only while this page stays open."
            : 'Making your radio show. This can take a minute.'}
        </p>
        {!show && !hasNoFile && (
          <progress value={done} max={script.length} aria-label="Lines recorded" className="w-full h-2 accent-brand-accent" />
        )}
        {show && (
          <>
            <audio ref={audioRef} src={show.url} controls aria-label={`Radio show: ${title}`} className="w-full" />
            <a href={show.url} download="chess-narrate-radio.wav" className={`${quiet} self-start`}>Save the audio</a>
          </>
        )}
        {hasNoFile && (
          <button onClick={isReading ? stopReading : read} className={`${main} self-start`}>{isReading ? 'Pause' : isMute ? 'Try again' : 'Read it aloud'}</button>
        )}

        <details open={isMute || undefined}>
          <summary className="min-h-11 flex items-center font-semibold cursor-pointer">Read the script</summary>
          {script.map(({ who, text, isChapter }, i) => (
            <p key={i} className={isChapter ? 'mt-5' : 'mt-1.5'}>
              <b className={who === 'caller' ? 'text-brand-accent' : 'text-emerald-600'}>{who === 'caller' ? 'Caller' : 'Analyst'}</b> <span lang={style.language}>{text}</span>
            </p>
          ))}
        </details>
      </div>
    </dialog>
  );
}
