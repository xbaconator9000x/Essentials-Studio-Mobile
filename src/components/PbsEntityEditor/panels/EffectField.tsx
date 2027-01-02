import type { Effect } from "../../../services/effects";
import { CheckField, Field, IdInput, OptionSelect, inp } from "../shared/form";

const ABILITY = [["like", "The same as another ability"], ["boosts", "Powers up moves of a type"], ["absorbs", "Heals from moves of a type"]] as const;
const ITEM = [["like", "The same as another item"], ["heals", "Restores HP"]] as const;

/** What a new ability or item does, for ones the game's scripts say nothing about. */
export function EffectField({ what, effect, ids, types = [], onChange }: {
  what: "ability" | "item";
  effect: Effect | undefined;
  /** The others that it could work like. */
  ids: readonly string[];
  types?: readonly string[];
  onChange: (effect: Effect | undefined) => void;
}) {
  const start = (kind: string) => onChange(kind === "like" ? { kind, id: "" } : kind === "heals" ? { kind, amount: 50 }
    : kind === "boosts" ? { kind, type: types[0] ?? "NORMAL", low: false } : kind === "absorbs" ? { kind, type: types[0] ?? "NORMAL" } : undefined);
  return (
    <div className="pbs-effect">
      <Field label="What it does">
        <OptionSelect label="What it does" value={effect?.kind} blank="Only what the game's scripts say" options={what === "ability" ? ABILITY : ITEM} onChange={start} />
      </Field>
      {effect?.kind === "like" && (
        <Field label="Works like">
          <IdInput label="Works like" required options={ids} value={effect.id} onChange={(id) => onChange({ kind: "like", id })} style={inp} />
        </Field>
      )}
      {(effect?.kind === "boosts" || effect?.kind === "absorbs") && (
        <Field label="Type of move">
          <IdInput label="Type of move" required options={types} value={effect.type} onChange={(type) => onChange({ ...effect, type })} style={inp} />
        </Field>
      )}
      {effect?.kind === "boosts" && <CheckField label="Only when its HP is low, like Blaze" checked={effect.low} onChange={(low) => onChange({ ...effect, low })} />}
      {effect?.kind === "heals" && (
        <Field label="HP restored">
          <input type="number" min={1} max={999} value={effect.amount || ""} style={inp} onChange={(event) => onChange({ kind: "heals", amount: Math.min(999, Math.max(0, parseInt(event.target.value, 10) || 0)) })} />
        </Field>
      )}
      {effect && <small>{effect.kind === "like" && !effect.id ? "Choose one, or it won't do anything." : "Kept in a plugin called Essentials Studio effects. The game sets it up the next time you playtest."}</small>}
    </div>
  );
}
