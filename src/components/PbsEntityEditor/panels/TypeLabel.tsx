import { useEffect, useState } from "react";
import { makeTypeLabel, typeLabel } from "../../../services/typeLabels";
import { Field } from "../shared/form";

/** What the game shows for a type, and a way to make one for a type that has nothing. */
export function TypeLabel({ projectPath, name, position, like, onMade }: {
  projectPath: string; name: string; position: number;
  /** The row to shape a new one after. */
  like: number;
  onMade: (position: number) => void;
}) {
  const [shown, setShown] = useState<{ key: string; label: string | null } | null>(null);
  const [colour, setColour] = useState("#4fa3a5");
  const [making, setMaking] = useState(false);
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [made, setMade] = useState(0);
  const key = `${projectPath}\n${position}\n${made}`;
  useEffect(() => {
    let current = true;
    void typeLabel(projectPath, position).then((label) => { if (current) setShown({ key, label }); });
    return () => { current = false; };
  }, [projectPath, position, key]);
  const label = shown?.key === key ? shown.label : undefined;
  const make = async () => {
    setMaking(true); setError(null);
    try { onMade(await makeTypeLabel(projectPath, { name, colour, like })); setMade(made + 1); setOpen(false); }
    catch (reason) { setError(reason instanceof Error ? reason.message : String(reason)); }
    setMaking(false);
  };
  return (
    <Field label="Label in the game">
      <div className="pbs-type-label">
        {label ? <img src={label} alt={`Label at position ${position}`} /> : label === null && <span>Nothing at this position, so it would be blank.</span>}
        {open ? (
          <>
            <label>Colour <input type="color" value={colour} onChange={(event) => setColour(event.target.value)} /></label>
            <button type="button" className="pbs-quiet-button" disabled={making || !name.trim()} onClick={() => void make()}>{making ? "Making it…" : "Add it to the pictures"}</button>
          </>
        ) : <button type="button" className="pbs-quiet-button" onClick={() => setOpen(true)}>Make a label…</button>}
      </div>
      {open && <small>Draws the type’s name and its battle button, and adds them to the end of the game’s pictures.</small>}
      {error && <small role="alert" className="pbs-type-label-error">{error}</small>}
    </Field>
  );
}
