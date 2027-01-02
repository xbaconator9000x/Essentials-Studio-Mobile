import { EVOLUTION_METHODS, evolutionNeeds, evolutionNumber } from "../../../../services/pbsOptions";
import type { Evolution } from "../../../../types/pbsEntityTypes";
import { IdInput, OptionSelect, evInp } from "../../shared/form";
import { usePbsEntityContext } from "../../PbsEntityContext";

const LISTS = { item: ["Item", "items.txt"], move: ["Move", "moves.txt"], type: ["Type", "types.txt"], species: ["Pokémon", "pokemon.txt"] } as const;

export function EvolutionsTab({
  evolutions,
  pokemonNames,
  onChange,
}: {
  evolutions: Evolution[];
  pokemonNames: string[];
  onChange: (evos: Evolution[]) => void;
}) {
  const { pbsIndex, mapNames } = usePbsEntityContext();

  const edit = (index: number, patch: Partial<Evolution>) =>
    onChange(evolutions.map((evo, i) => (i === index ? { ...evo, ...patch } : evo)));

  /** The level, item or whatever else this way of evolving needs. */
  const detail = (evo: Evolution, i: number) => {
    const needs = evolutionNeeds(evo.method), style = { ...evInp, flex: 1 }, value = evo.parameter ?? "";
    const set = (parameter: string) => edit(i, { parameter });
    if (needs === "nothing" && !value) return null;
    if (needs === "map") return <OptionSelect label="Map" value={value} blank="Choose a map" style={style} onChange={set}
      options={[...mapNames].sort(([a], [b]) => a - b).map(([id, name]) => [String(id), name] as const)} />;
    if (needs in LISTS) {
      const [label, file] = LISTS[needs as keyof typeof LISTS];
      return <IdInput label={label} options={pbsIndex.get(file) ?? []} value={value} onChange={set} placeholder={label} style={style} />;
    }
    const label = needs === "number" ? evolutionNumber(evo.method) : "Detail";
    return <input value={value} inputMode={needs === "number" ? "numeric" : undefined} onChange={(e) => set(e.target.value)} aria-label={label} placeholder={label} style={style} />;
  };

  return (
    <div>

      <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
        {evolutions.map((evo, i) => (
          <div key={i} style={{ display: "flex", alignItems: "center", gap: 6, padding: "6px 8px", background: "var(--color-card)", borderRadius: 4 }}>
            <span style={{ fontSize: 10, color: "var(--color-overlay0)", width: 16 }}>→</span>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div className="pbs-evolution">
                <IdInput label="Pokémon" options={pokemonNames} value={evo.species} onChange={(value) => edit(i, { species: value })} placeholder="Species" style={{ ...evInp, flex: 1 }} />
                <IdInput label="Method" options={EVOLUTION_METHODS} value={evo.method} onChange={(method) => edit(i, { method, ...(evolutionNeeds(method) === evolutionNeeds(evo.method) ? {} : { parameter: "" }) })} placeholder="Method" style={{ ...evInp, flex: 1 }} />
                {detail(evo, i)}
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
