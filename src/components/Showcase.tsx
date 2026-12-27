import { Chessboard } from 'react-chessboard';
import type { useLook } from '../lib/look';
import { SHOWCASE_POSITION } from '../lib/showcase';

interface Props {
  look: ReturnType<typeof useLook>;
  orientation: 'white' | 'black';
  onPlay: () => void;
}

// The first thing on the homepage: a famous game, one tap away from being called by the commentators
export default function Showcase({ look, orientation, onPlay }: Props) {
  return (
    <button
      type="button"
      onClick={onPlay}
      className="group relative block w-full max-w-[500px] max-sm:-mx-4 max-sm:w-[calc(100%+2rem)] max-sm:max-w-none aspect-square sm:rounded-md overflow-hidden shadow-lvl2 cursor-pointer focus-visible:ring-4 focus-visible:ring-brand-accent focus-visible:outline-hidden"
    >
      <span aria-hidden="true" inert className="block pointer-events-none">
        <Chessboard
          options={{
            id: 'showcase',
            position: SHOWCASE_POSITION,
            boardOrientation: orientation,
            allowDragging: false,
            ...look.boardOptions,
          }}
        />
      </span>
      <span className="absolute inset-0 grid place-items-center bg-black/35 group-hover:bg-black/25 transition-colors">
        <span className="mx-4 flex items-center gap-4 rounded-pill bg-white text-[#171717] py-3 pl-3 pr-7 text-left shadow-lvl5">
          <span className="grid place-items-center w-14 h-14 shrink-0 rounded-full bg-brand-accent text-white">
            <svg aria-hidden="true" className="w-8 h-8 fill-current" viewBox="0 0 24 24"><path d="M8 5v14l11-7z" /></svg>
          </span>
          <span>
            <span className="block text-lg font-semibold leading-tight">Watch the Opera Game</span>
            <span className="block text-sm text-[#4d4d4d]">Paris, 1858. Find the mate.</span>
          </span>
        </span>
      </span>
    </button>
  );
}
