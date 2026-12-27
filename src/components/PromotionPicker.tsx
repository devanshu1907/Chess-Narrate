import type { PieceRenderObject } from 'react-chessboard';

const CHOICES = [
  ['q', 'queen'],
  ['n', 'knight'],
  ['r', 'rook'],
  ['b', 'bishop'],
] as const;

interface Props {
  square: string; // where the pawn lands
  orientation: 'white' | 'black';
  pieces: PieceRenderObject;
  onPick: (piece: string) => void;
  onCancel: () => void;
}

// Covers the board with the four choices in a column, starting at the square where the pawn lands
export default function PromotionPicker({ square, orientation, pieces, onPick, onCancel }: Props) {
  const color = square[1] === '8' ? 'white' : 'black';
  const file = square.charCodeAt(0) - 97;
  const column = orientation === 'white' ? file : 7 - file;

  return (
    <div
      role="dialog"
      aria-label="Choose a piece for your pawn"
      className="absolute inset-0 z-20 bg-black/50"
      onClick={onCancel}
      onKeyDown={(e) => e.key === 'Escape' && onCancel()}
    >
      <div
        className={`absolute w-1/8 h-1/2 flex shadow-lvl5 ${color === orientation ? 'top-0 flex-col' : 'bottom-0 flex-col-reverse'}`}
        style={{ left: `${column * 12.5}%` }}
      >
        {CHOICES.map(([piece, name]) => (
          <button
            key={piece}
            autoFocus={piece === 'q'}
            aria-label={`Promote to ${name}`}
            className="flex-1 min-h-0 bg-[#e2e8f0] hover:bg-white focus-visible:bg-white focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand-accent cursor-pointer"
            onClick={(e) => {
              e.stopPropagation();
              onPick(piece);
            }}
          >
            {pieces[color[0] + piece.toUpperCase()]()}
          </button>
        ))}
      </div>
    </div>
  );
}
