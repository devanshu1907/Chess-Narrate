import { useEffect, useRef, useState } from 'react';
import { report } from '../lib/events';
import { readInput } from '../lib/input';
import { loadPlayer, savePlayer } from '../lib/player';
import { unpackGame, type SharedGame } from '../lib/share';
import { ImportError, latestGames, lichessGamePgn, SITES, type ImportedGame, type Site } from '../lib/import';

interface Props {
  inputId: string;
  samplePgn: string;
  initialGames: ImportedGame[]; // the saved player's latest games, if they are already here
  onPgn: (pgn: string, color?: 'white' | 'black', played?: ImportedGame) => Promise<string>; // returns what went wrong, or nothing
  onFen: (fen: string) => void;
  onShared: (game: SharedGame) => void;
}

const OUTCOME_COLOR = { Won: 'text-emerald-600', Lost: 'text-brand-danger', Draw: 'text-brand-body' };
const formatDate = (time: number) => new Date(time).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });

// One box for a username, a game, a position or a Lichess link. A username lists the latest games to pick from.
export default function GameImport({ inputId, samplePgn, initialGames, onPgn, onFen, onShared }: Props) {
  const [site, setSite] = useState<Site>(() => loadPlayer()?.site ?? (window.location.hash === '#open-lichess' ? 'lichess' : 'chesscom'));
  const [text, setText] = useState(() => loadPlayer()?.name ?? '');
  const [games, setGames] = useState<ImportedGame[]>(initialGames);
  const [pickedId, setPickedId] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');
  const searchRef = useRef(0); // goes up with each search, so a slow one can't replace a newer one

  const listRef = useRef<HTMLUListElement>(null);

  useEffect(() => () => { searchRef.current++; }, []);

  // Games that were just looked up can be below the screen. The ones that were here from the start don't move the page.
  useEffect(() => {
    if (searchRef.current > 0) listRef.current?.scrollIntoView({ block: 'nearest' });
  }, [games]);

  const submit = async () => {
    const id = ++searchRef.current;
    const isCurrent = () => id === searchRef.current;
    const input = readInput(text);
    setGames([]);
    setPickedId('');
    setError('');
    setIsLoading(true);
    // Puts a phone's keyboard away, which would cover the games
    if (window.matchMedia('(pointer: coarse)').matches) (document.activeElement as HTMLElement | null)?.blur();
    try {
      if (input.kind === 'problem') {
        setError(input.message);
      } else if (input.kind === 'fen') {
        onFen(input.fen);
      } else if (input.kind === 'shared') {
        let game: SharedGame;
        try {
          game = unpackGame(input.search);
        } catch {
          throw new ImportError('This link is broken. Ask for it again.');
        }
        onShared(game);
      } else if (input.kind === 'pgn') {
        const wrong = await onPgn(input.pgn);
        if (isCurrent()) setError(wrong);
      } else if (input.kind === 'lichessGame') {
        const pgn = await lichessGamePgn(input.id);
        if (!isCurrent()) return;
        const wrong = await onPgn(pgn, input.color);
        if (isCurrent()) setError(wrong);
      } else {
        if (input.site) setSite(input.site);
        const from = input.site ?? site;
        const found = await latestGames(from, input.name);
        if (!isCurrent()) return;
        setGames(found);
        savePlayer(from, input.name, found);
      }
    } catch (err) {
      if (!isCurrent()) return;
      if (!(err instanceof ImportError)) {
        console.error('Opening the game failed:', err);
        report('import');
      }
      setError(err instanceof ImportError ? err.message : 'Something went wrong. Try again.');
    } finally {
      if (isCurrent()) setIsLoading(false);
    }
  };

  // Opens a listed game or the sample. Anything still loading would replace it, so that is dropped.
  const open = async (pgn: string, played?: ImportedGame) => {
    const id = ++searchRef.current;
    setIsLoading(false);
    setError('');
    const wrong = await onPgn(pgn, played?.userColor, played);
    if (id === searchRef.current) setError(wrong);
  };

  // The games on screen belong to the other site, so they go, and so does a search still running there
  const chooseSite = (next: Site) => {
    if (next === site) return;
    searchRef.current++;
    setSite(next);
    setGames([]);
    setError('');
    setIsLoading(false);
  };

  return (
    <div className="flex flex-col gap-3">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
        className="flex flex-col gap-3"
      >
        <label htmlFor={inputId} className="text-sm text-brand-body">
          Your username, a game (PGN), a position (FEN) or a Lichess link
        </label>
        {/* 16px text, or iPhones zoom the page in when the box is tapped */}
        <textarea
          id={inputId}
          rows={2}
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key !== 'Enter' || e.shiftKey || e.nativeEvent.isComposing) return;
            e.preventDefault();
            if (!isLoading) submit();
          }}
          autoCapitalize="none"
          autoCorrect="off"
          autoComplete="off"
          spellCheck={false}
          enterKeyHint="go"
          className="w-full bg-brand-canvas border border-brand-hairline rounded-sm px-3 py-2 text-base text-brand-ink focus-visible:ring-2 focus-visible:ring-brand-accent focus-visible:outline-hidden"
        />

        <div role="group" aria-label="Which site a username is from" className="flex items-center gap-2">
          <span className="text-sm text-brand-body">I play on</span>
          {(Object.keys(SITES) as Site[]).map((option) => (
            <button
              key={option}
              type="button"
              aria-pressed={site === option}
              onClick={() => chooseSite(option)}
              className={`flex-1 min-h-10 px-2 rounded-sm text-sm border transition-colors focus-visible:ring-2 focus-visible:ring-brand-accent focus-visible:outline-hidden cursor-pointer ${
                site === option
                  ? 'border-brand-accent bg-brand-accent/5 text-brand-accent font-semibold'
                  : 'border-brand-hairline text-brand-body hover:bg-brand-canvas-soft2'
              }`}
            >
              {SITES[option]}
            </button>
          ))}
        </div>

        <div className="flex gap-2">
          <button
            type="submit"
            disabled={isLoading}
            className="flex-1 px-6 py-2 rounded-pill text-sm font-semibold bg-brand-primary text-brand-on-primary hover:opacity-90 disabled:opacity-60 transition-opacity focus-visible:ring-2 focus-visible:ring-brand-accent/50 focus-visible:outline-hidden cursor-pointer"
          >
            {isLoading ? 'Opening…' : 'Open'}
          </button>
          <button
            type="button"
            onClick={() => {
              setGames([]);
              open(samplePgn);
            }}
            className="px-4 py-2 rounded-pill text-sm font-semibold bg-brand-canvas text-brand-ink border border-brand-hairline hover:bg-brand-canvas-soft2 transition-colors focus-visible:ring-2 focus-visible:ring-brand-accent/50 focus-visible:outline-hidden cursor-pointer"
          >
            Load Sample
          </button>
        </div>
      </form>

      <div aria-live="polite">
        {error && (
          <p className="text-sm text-brand-danger bg-brand-danger/5 border border-brand-danger/20 rounded-sm p-3">{error}</p>
        )}
        {games.length > 0 && <p className="text-xs text-brand-body">Latest games, newest first. Tap one to open it. The ones you open become <a href="/season/" className="text-brand-accent underline underline-offset-2">your season</a>.</p>}
      </div>

      {games.length > 0 && (
        <ul ref={listRef} className="scroll-mt-24 scroll-mb-16 divide-y divide-brand-hairline border border-brand-hairline rounded-sm max-h-72 overflow-y-auto">
          {games.map((game) => (
            <li key={game.id}>
              <button
                type="button"
                aria-current={game.id === pickedId ? 'true' : undefined}
                onClick={() => {
                  setPickedId(game.id);
                  open(game.pgn, game);
                }}
                className={`w-full min-h-11 px-3 py-2 flex items-center gap-3 text-left text-sm transition-colors focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand-accent focus-visible:outline-hidden cursor-pointer ${
                  game.id === pickedId ? 'bg-brand-accent/10' : 'hover:bg-brand-canvas-soft2'
                }`}
              >
                <span className={`w-10 shrink-0 font-semibold ${OUTCOME_COLOR[game.outcome]}`}>{game.outcome}</span>
                <span className="flex-1 min-w-0">
                  <span className="sr-only">as {game.userColor} </span>
                  <span className="block truncate text-brand-ink">vs {game.opponent}</span>
                  {game.opponentRating && <span className="block text-xs text-brand-body">{game.opponentRating}</span>}
                </span>
                <span className="shrink-0 text-xs text-brand-body text-right">
                  <span className="capitalize">{game.speed}</span>, {formatDate(game.endedAt)}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
