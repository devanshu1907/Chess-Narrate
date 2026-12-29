import { useRef, useState } from 'react';
import { MAX_GAMES, packHistory, restoreHistory } from '../lib/memory';

interface Props {
  player: string | null; // whose season is on screen. Null while there are no games to save.
  onLoad: (player: string | null) => void; // with the player to show, if the file names one
}

const TOO_BIG = 5_000_000; // a full history is a fraction of this

const games = (count: number) => `${count} ${count === 1 ? 'game' : 'games'}`;

function saveFile(player: string) {
  const url = URL.createObjectURL(new Blob([packHistory(player)], { type: 'application/json' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = `chess-narrate-history-${new Date().toLocaleDateString('sv')}.json`; // like 2026-12-29
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 60_000); // a phone may ask first
}

// Takes the history to another browser as a file, because there are no accounts
export default function HistoryFile({ player, onLoad }: Props) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [message, setMessage] = useState<{ text: string; isProblem?: boolean } | null>(null);

  const loadFile = async (file: File) => {
    setMessage(null);
    const text = file.size > TOO_BIG ? '' : await file.text().catch(() => '');
    const result = restoreHistory(text);
    if ('problem' in result) {
      setMessage({
        isProblem: true,
        text: result.problem === 'notSaved'
          ? "Your browser didn't let us store the games. It may be in private mode, or out of space."
          : `"${file.name}" isn't a history file from this site. Pick the one that "Save my history" made.`,
      });
    } else {
      const { added, known, dropped } = result;
      setMessage({
        text: [
          added ? `Added ${games(added)}.` : known ? 'You already had every game in this file.' : 'There were no new games to add.',
          added && known ? `You already had ${known} more.` : '',
          dropped ? `Only the latest ${MAX_GAMES} are kept, so the oldest ${dropped} didn't fit.` : '',
        ].filter(Boolean).join(' '),
      });
      onLoad(result.player);
    }
  };

  const button = 'min-h-11 px-5 rounded-pill text-sm font-semibold border border-brand-hairline-strong text-brand-ink hover:bg-brand-canvas-soft2 cursor-pointer focus-visible:ring-2 focus-visible:ring-brand-accent focus-visible:outline-hidden';

  return (
    <section className="pt-6 border-t border-brand-hairline flex flex-col gap-3">
      <h2 className="text-xl font-semibold tracking-tight text-brand-ink">Keep your history</h2>
      <p className="text-base text-brand-body">
        Your history is only in this browser. Save it as a file, then load that file on a new phone or computer. Loading adds to the games that are there.
      </p>
      <div className="flex flex-wrap gap-2">
        {player && <button type="button" onClick={() => saveFile(player)} className={button}>Save my history</button>}
        <button type="button" onClick={() => inputRef.current!.click()} className={button}>Load my history</button>
        <input
          ref={inputRef}
          type="file"
          accept=".json,application/json"
          hidden
          aria-label="History file"
          onChange={(event) => {
            const file = event.target.files?.[0];
            event.target.value = ''; // so the same file can be picked again
            if (file) loadFile(file);
          }}
        />
      </div>
      <p role="status" className={`text-sm wrap-anywhere ${message?.isProblem ? 'text-brand-danger' : 'text-brand-ink'}`}>{message?.text}</p>
    </section>
  );
}
