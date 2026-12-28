import { useEffect, useMemo, useRef, useState } from 'react';
import type { BeatGame } from '../lib/beats';
import { CLIP_LENGTH, planClip } from '../lib/clip';
import { CLIP_HEIGHT, CLIP_WIDTH, loadClipArt, recordClip } from '../lib/clipVideo';
import type { Commentary } from '../lib/commentary';
import type { useLook } from '../lib/look';
import type { GameDetails, Side } from '../lib/pgn';
import type { Style } from '../lib/style';

interface Props {
  game: BeatGame;
  commentary: Commentary[];
  details: GameDetails | null;
  orientation: Side;
  style: Style;
  look: ReturnType<typeof useLook>;
  onBack: () => void;
}

const LEFT_PAGE = 'left the page';

// Records the key moment as a tall video. It plays while it records, so the visitor sees what they get.
export default function ClipMaker({ game, commentary, details, orientation, style, look, onBack }: Props) {
  const clip = useMemo(() => planClip(game, commentary, details, orientation, style), [game, commentary, details, orientation, style]);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const lookRef = useRef(look); // as it was at the start: the clip shouldn't change halfway
  const [attempt, setAttempt] = useState(0);
  const [seconds, setSeconds] = useState(0);
  const [problem, setProblem] = useState('');
  const [video, setVideo] = useState<{ file: File; url: string } | null>(null);

  useEffect(() => {
    const stopper = new AbortController();
    // A hidden page stops drawing, which would leave a hole in the video
    const onHide = () => { if (document.hidden) stopper.abort(LEFT_PAGE); };
    document.addEventListener('visibilitychange', onHide);
    let url = '';
    setProblem('');
    setSeconds(0);
    setVideo(null);

    (async () => {
      try {
        const art = await loadClipArt(lookRef.current);
        if (!canvasRef.current) return;
        const blob = await recordClip(canvasRef.current, clip, game, art, stopper.signal, (time) => setSeconds(Math.floor(time / 1000)));
        const file = new File([blob], `chess-narrate-clip.${blob.type.includes('mp4') ? 'mp4' : 'webm'}`, { type: blob.type });
        url = URL.createObjectURL(file);
        setVideo({ file, url });
      } catch (error) {
        if (error === LEFT_PAGE) setProblem('Recording stopped because you left the page. Keep it open for the 20 seconds.');
        else if (!stopper.signal.aborted) {
          console.warn('Could not record the clip:', error);
          setProblem("Your browser couldn't record the clip.");
        }
      } finally {
        document.removeEventListener('visibilitychange', onHide);
      }
    })();

    return () => {
      document.removeEventListener('visibilitychange', onHide);
      stopper.abort();
      if (url) URL.revokeObjectURL(url);
    };
  }, [clip, game, attempt]);

  const canShare = !!video && !!navigator.canShare?.({ files: [video.file] });
  const share = () => navigator.share({ files: [video!.file] }).catch(() => {}); // they closed the share sheet

  const button = 'min-h-11 px-5 inline-flex items-center rounded-pill text-sm font-semibold border cursor-pointer focus-visible:ring-2 focus-visible:ring-brand-accent focus-visible:outline-hidden';
  const main = `${button} border-brand-primary bg-brand-primary text-brand-on-primary hover:opacity-90`;
  const quiet = `${button} border-brand-hairline-strong hover:bg-brand-canvas-soft2`;
  const screen = 'h-[min(65dvh,640px)] aspect-[9/16] rounded-md border border-brand-hairline bg-[#0a0a0a]';

  return (
    <section aria-label="Clip of the key moment" className="max-sm:mx-3 flex flex-col items-center gap-4">
      {video ? (
        <video src={video.url} controls playsInline className={screen} />
      ) : (
        <canvas ref={canvasRef} width={CLIP_WIDTH} height={CLIP_HEIGHT} role="img" aria-label="The clip being recorded" className={screen} />
      )}
      <p role="status" className="text-center text-sm text-brand-body">
        {problem || (video ? 'Your clip is ready.' : 'Recording your clip. Keep this page open.')}
        {!problem && !video && <span aria-hidden="true"> {seconds} of {CLIP_LENGTH / 1000} seconds</span>}
      </p>
      <div className="flex flex-wrap justify-center gap-2">
        {canShare && <button onClick={share} className={main}>Share video</button>}
        {video && <a href={video.url} download={video.file.name} className={canShare ? quiet : main}>Save video</a>}
        {problem && <button onClick={() => setAttempt(attempt + 1)} className={main}>Try again</button>}
        <button onClick={onBack} className={quiet}>Back</button>
      </div>
    </section>
  );
}
