import type { PokemonEntry } from "../../../../types/pbsEntityTypes";
import { ProjectGraphic } from "../../../shared/ProjectGraphic";

export function EvolutionChain({
  entry,
  all,
  projectPath,
}: {
  entry: PokemonEntry;
  all: PokemonEntry[];
  projectPath: string;
}) {
  if (!entry.evolutions.length) {
    return <div style={{ color: "var(--color-overlay0)", fontSize: 11, padding: 8 }}>No evolutions defined.</div>;
  }

  return (
    <div style={{ display: "flex", alignItems: "center", flexWrap: "wrap", gap: 4 }}>
      {/* Base form */}
      <EvolutionNode id={entry.id} name={entry.name} projectPath={projectPath} />

      {entry.evolutions.map((evo, i) => {
        const target = all.find((p) => p.id === evo.species);
        return (
          <div key={i} style={{ display: "flex", alignItems: "center", gap: 4 }}>
            <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 1 }}>
              <span style={{ fontSize: 16, color: "var(--color-overlay0)" }}>→</span>
              <span style={{ fontSize: 12, color: "var(--color-subtext0)", maxWidth: 96, textAlign: "center" }}>
                {evo.method}{evo.parameter ? ` ${evo.parameter}` : ""}
              </span>
            </div>
            <EvolutionNode id={evo.species} name={target?.name ?? evo.species} projectPath={projectPath} />
          </div>
        );
      })}
    </div>
  );
}

function EvolutionNode({ id, name, projectPath }: { id: string; name: string; projectPath: string }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 2 }}>
      <ProjectGraphic projectPath={projectPath} path={`Pokemon/Front/${id}.png`} size={64} />
      <span style={{ fontSize: 13, color: "var(--color-text)", fontWeight: 600 }}>{name}</span>
    </div>
  );
}
