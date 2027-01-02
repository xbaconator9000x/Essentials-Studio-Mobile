/** Codes Essentials reads inside a message, by what they do. */
const CODES: readonly (readonly [name: string, code: string])[] = [
  ["Player’s name", "\\PN"], ["Blue", "\\b"], ["Red", "\\r"], ["Normal colour", "\\c[0]"],
  ["Short pause", "\\."], ["Long pause", "\\|"], ["Show their money", "\\G"],
];

/** Keeps the text box focused, so the phone's keyboard stays where it is. */
export function TextInserts({ onInsert }: { onInsert: (text: string) => void }) {
  return (
    <div className="text-inserts" role="group" aria-label="Add to the message">
      {CODES.map(([name, code]) => (
        <button key={name} type="button" onPointerDown={(event) => event.preventDefault()} onClick={() => onInsert(code)}>{name}</button>
      ))}
    </div>
  );
}
