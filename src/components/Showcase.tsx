import { Chessboard } from 'react-chessboard';
import type { useLook } from '../lib/look';

interface Props {
  look: ReturnType<typeof useLook>;
  orientation: 'white' | 'black';
  position: string;
  title: string;
  subtitle: string;
  percent?: number; // how ready it is, if it isn't yet
  isDisabled?: boolean;
  onPlay: () => void;
}

// The first thing on the homepage and on a shared link: a game, one tap away from being called by the commentators
export default function Showcase({ look, orientation, position, title, subtitle, percent, isDisabled, onPlay }: Props) {
  return (
    <button
      type="button"
      onClick={onPlay}
      disabled={isDisabled}
      className="group relative block w-full max-w-[500px] max-sm:-mx-4 max-sm:w-[calc(100%+2rem)] max-sm:max-w-none aspect-square sm:rounded-md sm:border border-brand-hairline overflow-hidden shadow-lvl2 cursor-pointer disabled:cursor-default focus-visible:ring-4 focus-visible:ring-brand-accent focus-visible:outline-hidden"
    >
      <span aria-hidden="true" inert className="block pointer-events-none">
        <Chessboard
          options={{
            id: 'showcase',
            position,
            boardOrientation: orientation,
            allowDragging: false,
            ...look.boardOptions,
          }}
        />
      </span>
      <span className="absolute inset-0 grid items-end justify-items-center sm:justify-items-end pb-2 sm:pr-1.5 bg-black/10 group-hover:bg-transparent transition-colors">
        <span className="relative max-w-[calc(100%-2rem)] flex items-center gap-3 sm:gap-2 rounded-pill border border-black/10 bg-white text-[#171717] py-1.5 pl-1.5 pr-6 sm:pr-3.5 sm:[&_*]:text-[13px] text-left shadow-lvl5 overflow-hidden">
          {percent !== undefined && (
            <span aria-hidden="true" className="absolute inset-y-0 left-0 bg-[#dbeafe] transition-[width] duration-300" style={{ width: `${percent}%` }} />
          )}
          <span className="relative grid place-items-center w-11 h-11 sm:w-10 sm:h-10 shrink-0 rounded-full bg-brand-accent text-white">
            <svg aria-hidden="true" className="w-6 h-6 fill-current" viewBox="0 0 24 24"><path d="M8 5v14l11-7z" /></svg>
          </span>
          <span className="relative min-w-0">
            <span className="block text-lg font-semibold leading-tight">{title}</span>
            <span className="block text-sm text-[#4d4d4d] wrap-anywhere">{subtitle}</span>
          </span>
        </span>
      </span>
    </button>
  );
}
