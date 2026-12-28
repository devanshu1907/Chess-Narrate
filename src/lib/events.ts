// Counts what visitors do and what breaks, with Google Analytics. Every value is a fixed word from this file, so a username,
// a player's name or a move can't end up in one. The privacy page describes them: keep the two in step.

// Where the game on the board came from. 'board' is one that was played or changed here.
export type GameSource = 'homepage' | 'username' | 'pasted' | 'sample' | 'shared_link' | 'board';

// What stopped working. 'page' is an error in our own code that nothing else caught.
export type Part = 'engine' | 'import' | 'voice' | 'maia' | 'page';

interface Events {
  game_opened: { game: GameSource };
  shared_link_opened: Record<string, never>;
  broadcast_started: { game: GameSource };
  broadcast_finished: { game: GameSource };
  key_move_played: { game: GameSource; result: 'found' | 'missed' }; // the first try at each stop
  link_shared: Record<string, never>;
  something_broke: { part: Part };
}

declare global {
  interface Window {
    gtag?: (command: 'event', name: string, values: object) => void; // see Layout.astro
  }
}

// It must never get in the way, so a blocked or broken Google Analytics changes nothing
export function track<Name extends keyof Events>(name: Name, values: Events[Name]) {
  try {
    globalThis.window?.gtag?.('event', name, values);
  } catch (error) {
    console.warn('Could not count this:', error);
  }
}

const LEAVING = 1000; // leaving a page cuts its downloads off, and that looks like a failure until the page is gone

const broken = new Set<Part>();

// Counts each part once per page, however often it fails. The error itself stays here, because it could name a game or a player.
export function report(part: Part) {
  if (broken.has(part)) return;
  broken.add(part);
  setTimeout(() => track('something_broke', { part }), LEAVING);
}

// Whether an error comes from our own files. Browser extensions and Google's script make errors on our pages too.
export const isOurs = (error: unknown, origin: string) => {
  const { message, stack } = (error ?? {}) as Partial<Error>;
  return `${message} ${stack}`.includes(origin);
};

export function watchPage() {
  const check = (error: unknown) => { if (isOurs(error, location.origin)) report('page'); };
  window.addEventListener('error', ({ error }) => check(error));
  window.addEventListener('unhandledrejection', ({ reason }) => check(reason));
}
