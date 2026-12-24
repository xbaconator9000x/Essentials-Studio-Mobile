import { usePhoneLayout } from "../../hooks/usePhoneLayout";
import { confirmEditor } from "../../services/editorDialog";
import "./SaveBar.css";

interface Props {
  dirty: boolean;
  saving: boolean;
  /** Resolves false when the save failed and the screen has to stay open. */
  onSave: () => Promise<boolean>;
  /** Put back what was last saved, staying on this screen. */
  onDiscard: () => void;
  /** Leave the screen, asking first when there are unsaved changes. */
  onCancel: () => void;
  onClose?: () => void;
  className: string;
  saveClass: string;
  cancelClass: string;
}

/** Phones only show this once there is something to save. Leaving is done with × or Back. */
export function SaveBar({ dirty, saving, onSave, onDiscard, onCancel, onClose, className, saveClass, cancelClass }: Props) {
  const phone = usePhoneLayout();
  if (phone) {
    if (!dirty && !saving) return null;
    return (
      <div className="save-bar" role="group" aria-label="Unsaved changes">
        <button type="button" disabled={saving} onClick={async () => {
          if (await confirmEditor("Discard every change since the last save?")) onDiscard();
        }}>Discard</button>
        <button type="button" className="save-bar-save" disabled={saving} onClick={() => void onSave()}>
          {saving ? "Saving…" : "Save"}</button>
      </div>
    );
  }
  return (
    <div className={className}>
      <button className={saveClass} disabled={saving} onClick={async () => { if (await onSave()) onClose?.(); }}>OK</button>
      <button className={cancelClass} disabled={saving} onClick={onCancel}>Cancel</button>
      <button className={saveClass} disabled={!dirty || saving} onClick={() => void onSave()}>{saving ? "Saving..." : "Apply"}</button>
    </div>
  );
}
