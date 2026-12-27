import { BOARDS, PIECES, type BoardName, type PiecesName, type useLook } from '../lib/look';

// Each choice shows two squares and two pieces, because the real board can be off screen on a phone
export default function LookPicker({ look }: { look: ReturnType<typeof useLook> }) {
  const choice = (name: string, board: BoardName, pieces: PiecesName, isOn: boolean, onChoose: () => void) => {
    const { wN, bQ } = PIECES[pieces].set;
    return (
      <button
        key={name}
        type="button"
        aria-pressed={isOn}
        onClick={onChoose}
        className={`flex flex-col items-center gap-1 p-1.5 rounded-sm text-[11px] font-mono border transition-colors cursor-pointer focus-visible:ring-2 focus-visible:ring-brand-accent focus-visible:outline-hidden ${
          isOn
            ? 'border-brand-accent bg-brand-accent/5 text-brand-accent font-semibold'
            : 'border-brand-hairline hover:border-brand-hairline-strong hover:bg-brand-canvas text-brand-body'
        }`}
      >
        <span aria-hidden="true" className="flex rounded-xs overflow-hidden">
          <span className="w-7 h-7" style={{ backgroundColor: BOARDS[board].dark }}>{wN()}</span>
          <span className="w-7 h-7" style={{ backgroundColor: BOARDS[board].light }}>{bQ()}</span>
        </span>
        {name}
      </button>
    );
  };

  return (
    <>
      <div role="group" aria-label="Board" className="flex flex-col gap-1.5">
        <span className="text-[11px] font-mono text-brand-body select-none">Board</span>
        <div className="grid grid-cols-3 gap-1.5">
          {(Object.keys(BOARDS) as BoardName[]).map((id) =>
            choice(BOARDS[id].name, id, look.pieces, id === look.board, () => look.chooseBoard(id))
          )}
        </div>
      </div>
      <div role="group" aria-label="Pieces" className="flex flex-col gap-1.5">
        <span className="text-[11px] font-mono text-brand-body select-none">Pieces</span>
        <div className="grid grid-cols-4 max-[400px]:grid-cols-2 gap-1.5">
          {(Object.keys(PIECES) as PiecesName[]).map((id) =>
            choice(PIECES[id].name, look.board, id, id === look.pieces, () => look.choosePieces(id))
          )}
        </div>
      </div>
    </>
  );
}
