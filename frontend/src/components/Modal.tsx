import type { ReactNode } from 'react';

interface ModalProps {
  title: string;
  onClose: () => void;
  headerActions?: ReactNode;
  wide?: boolean;
  children: ReactNode;
}

export default function Modal({
  title,
  onClose,
  headerActions,
  wide = false,
  children,
}: ModalProps) {
  return (
    <div
      className="fixed inset-0 z-30 grid place-items-center overflow-y-auto bg-black/70 p-4 backdrop-blur-sm"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section
        aria-labelledby="modal-title"
        aria-modal="true"
        className={`max-h-[calc(100dvh-2rem)] w-full overflow-y-auto rounded-2xl border border-slate-700 bg-slate-900 p-6 shadow-2xl shadow-black/50 ${
          wide ? 'max-w-2xl' : 'max-w-lg'
        }`}
        role="dialog"
      >
        <div className="mb-5 flex items-center justify-between gap-4">
          <h2 className="font-serif text-xl text-amber-100" id="modal-title">
            {title}
          </h2>
          <div className="flex items-center gap-1">
            {headerActions}
            <button
              aria-label="Close dialog"
              className="rounded-lg px-2 py-1 text-slate-500 hover:bg-elevated hover:text-slate-100"
              onClick={onClose}
              type="button"
            >
              ✕
            </button>
          </div>
        </div>
        {children}
      </section>
    </div>
  );
}
