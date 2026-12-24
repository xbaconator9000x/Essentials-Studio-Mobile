import { useState } from "react";
import { useBackToClose } from "../../hooks/useBackToClose";
import "./TextPrompt.css";

/** Ask for one line of text. */
export function TextPrompt({ title, label, value, action, onSubmit, onClose }: {
  title: string; label: string; value: string; action: string;
  onSubmit: (text: string) => void; onClose: () => void;
}) {
  const [text, setText] = useState(value);
  useBackToClose(onClose);
  const next = text.trim();
  return (
    <div className="text-prompt-overlay">
      <form className="text-prompt" role="dialog" aria-modal="true" aria-label={title}
        onSubmit={(event) => { event.preventDefault(); if (next && next !== value) onSubmit(next); }}>
        <h2>{title}</h2>
        <input autoFocus aria-label={label} value={text} onFocus={(event) => event.target.select()}
          onChange={(event) => setText(event.target.value)} />
        <div>
          <button type="button" onClick={onClose}>Cancel</button>
          <button type="submit" disabled={!next || next === value}>{action}</button>
        </div>
      </form>
    </div>
  );
}
