import type { ReactNode } from "react";
import { useBackToClose } from "../../hooks/useBackToClose";
import "./BottomSheet.css";

/** Options that slide over the bottom of a phone screen. Back, or a tap outside, closes it. */
export function BottomSheet({ title, plain = false, onClose, children }: {
  title: string;
  /** Leave what is behind it undimmed, where its colours matter. */
  plain?: boolean;
  onClose: () => void; children: ReactNode;
}) {
  useBackToClose(onClose);
  return (
    <div className={`bottom-sheet-overlay${plain ? " is-plain" : ""}`} onClick={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <section className="bottom-sheet" role="dialog" aria-modal="true" aria-label={title}>
        <header>
          <h2>{title}</h2>
          <button type="button" aria-label={`Close ${title.toLowerCase()}`} onClick={onClose}>×</button>
        </header>
        <div className="bottom-sheet-body">{children}</div>
      </section>
    </div>
  );
}
