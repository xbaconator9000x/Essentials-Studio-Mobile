import { EVOLUTION_METHODS } from "../../../../services/pbsOptions";
import type { Evolution } from "../../../../types/pbsEntityTypes";
import { IdInput, evInp } from "../../shared/form";

export function EvolutionsTab({
  evolutions,
  pokemonNames,
  onChange,
}: {
  evolutions: Evolution[];
  pokemonNames: string[];
  onChange: (evos: Evolution[]) => void;
}) {

  const edit = (index: number, patch: Partial<Evolution>) =>
    onChange(evolutions.map((evo, i) => (i === index ? { ...evo, ...patch } : evo)));

  return (
    <div>

      <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
        {evolutions.map((evo, i) => (
          <div key={i} style={{ display: "flex", alignItems: "center", gap: 6, padding: "6px 8px", background: "var(--color-card)", borderRadius: 4 }}>
            <span style={{ fontSize: 10, color: "var(--color-overlay0)", width: 16 }}>→</span>
            <div style={{ display: "flex", flexDirection: "column", gap: 2, flex: 1 }}>
              <div style={{ display: "flex", gap: 4 }}>
                <IdInput label="Pokémon" options={pokemonNames} value={evo.species} onChange={(value) => edit(i, { species: value })} placeholder="Species" style={{ ...evInp, flex: 1 }} />
                <IdInput label="Method" options={EVOLUTION_METHODS} value={evo.method} onChange={(value) => edit(i, { method: value })} placeholder="Method" style={{ ...evInp, flex: 1 }} />
                <input value={evo.parameter ?? ""} onChange={(e) => edit(i, { parameter: e.target.value })} aria-label="Level, item or other detail" placeholder="Level, item…" style={{ ...evInp, flex: 1 }} />
              </div>
            </div>
            <button className="pbs-row-remove" aria-label="Remove" onClick={() => onChange(evolutions.filter((_, j) => j !== i))} style={{ background: "none", border: "none", cursor: "pointer", color: "var(--color-peach)", fontSize: 13 }}>×</button>
          </div>
        ))}
        <button className="pbs-add-button" onClick={() => onChange([...evolutions, { species: "", method: "Level", parameter: "" }])} style={{ alignSelf: "flex-start", fontSize: 11, padding: "3px 10px", background: "var(--color-blue)", color: "#fff", border: "none", borderRadius: 3, cursor: "pointer" }}>
          + Add Evolution
        </button>
      </div>
    </div>
  );
}
