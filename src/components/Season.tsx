import { useState } from 'react';
import { SITES, playerId, type Site } from '../lib/import';
import { rememberedGames, type Summary } from '../lib/memory';
import { loadPlayer } from '../lib/player';
import { FEWEST_GAMES, season, SEASON_LENGTH } from '../lib/season';
import HistoryFile from './HistoryFile';

const OUTCOME = {
  Won: { letter: 'W', color: 'bg-emerald-700 text-white' },
  Lost: { letter: 'L', color: 'bg-brand-danger text-white' },
  Draw: { letter: 'D', color: 'bg-brand-canvas-soft2 text-brand-ink' },
};
const formatDate = (time: number) => new Date(time).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
const describe = ({ outcome, opponent, side, endedAt }: Summary) =>
  `${outcome === 'Draw' ? 'Drew' : outcome} against ${opponent} as ${side}, ${formatDate(endedAt)}`;

// "anna on Lichess"
function nameOf(player: string) {
  const [site, name] = player.split(/:(.*)/);
  return `${name} on ${SITES[site as Site] ?? site}`;
}

const LINK = 'focus-visible:ring-2 focus-visible:ring-brand-accent focus-visible:outline-hidden rounded-xs';

// The last games of a player as a story. It only reads what the browser remembers.
export default function Season() {
  const [all, setAll] = useState(rememberedGames);
  const players = [...new Set([...all].reverse().map(({ player }) => player))]; // who played last comes first
  const [chosen, setChosen] = useState(() => {
    const saved = loadPlayer();
    const id = saved && playerId(saved.site, saved.name);
    return id && players.includes(id) ? id : players[0];
  });
  const games = all.filter(({ player }) => player === chosen);
  const story = season(games);

  const showLoaded = (player: string | null) => {
    const loaded = rememberedGames();
    setAll(loaded);
    setChosen((now) => player ?? now ?? loaded.at(-1)?.player);
  };

  return (
    <div className="flex flex-col gap-8">
      {players.length > 1 && (
        <label className="flex items-center gap-3 text-sm text-brand-body">
          Player
          <select value={chosen} onChange={(event) => setChosen(event.target.value)}
            className={`min-h-11 min-w-0 px-3 rounded-sm text-base border border-brand-hairline bg-brand-canvas text-brand-ink cursor-pointer ${LINK}`}>
            {players.map((player) => <option key={player} value={player}>{nameOf(player)}</option>)}
          </select>
        </label>
      )}

      {!story ? (
        <div className="flex flex-col items-start gap-4 text-base text-brand-body">
          <p>
            {games.length ? `${games.length} of ${FEWEST_GAMES} games so far. ` : 'No games yet. '}
            Type your username on the homepage and open your games one by one. Each one joins your season when its analysis is done.
          </p>
          <a href="/" className={`min-h-11 px-6 inline-flex items-center rounded-pill text-sm font-semibold bg-brand-primary text-brand-on-primary hover:opacity-90 ${LINK}`}>Open a game</a>
        </div>
      ) : (
        <>
          <section aria-label="Results" className="flex flex-col gap-3">
            <p className="text-lg text-brand-ink wrap-anywhere">
              <b>{nameOf(chosen)}</b>: {story.won} won, {story.drawn} drawn, {story.lost} lost.
            </p>
            <ol className="flex flex-wrap gap-1.5">
              {story.games.map((game) => (
                <li key={game.id}>
                  <a href={game.link} title={describe(game)} aria-label={describe(game)}
                    className={`w-11 h-11 grid place-items-center font-mono font-bold text-sm border border-brand-hairline hover:opacity-80 ${OUTCOME[game.outcome].color} ${LINK}`}>
                    {OUTCOME[game.outcome].letter}
                  </a>
                </li>
              ))}
            </ol>
            <p className="text-sm text-brand-body">
              {story.games.length < SEASON_LENGTH
                ? `${story.games.length} of ${SEASON_LENGTH} games, oldest first. Only the ones you opened here count, so open more to fill your season.`
                : `The last ${SEASON_LENGTH} games you opened here, oldest first.`}
            </p>
          </section>

          {story.chapters.map(({ title, text, games: proof }) => (
            <section key={title} className="pt-6 border-t border-brand-hairline flex flex-col gap-2">
              <h2 className="text-xl font-semibold tracking-tight text-brand-ink">{title}</h2>
              <p className="text-base text-brand-ink wrap-anywhere">{text}</p>
              <ul>
                {proof.map((game) => (
                  <li key={game.id}>
                    <a href={game.link} className={`min-h-11 inline-flex items-center text-sm text-brand-accent underline underline-offset-4 wrap-anywhere ${LINK}`}>{describe(game)}</a>
                  </li>
                ))}
              </ul>
            </section>
          ))}
          {!story.chapters.length && <p className="text-base text-brand-body">No story stands out yet. A few more games will change that.</p>}
        </>
      )}

      <HistoryFile player={all.length ? chosen : null} onLoad={showLoaded} />
    </div>
  );
}
