import { useState } from "react";
import { NATURES } from "../../services/pbsOptions";
import { fears, movesFor, reward, speciesOf, usualMoves, type BattleData } from "../../services/team";
import type { BaseStats, TrainerPokemon } from "../../types/pbsEntityTypes";
import { PokemonIconSprite } from "../PbsEntityEditor/panels/pokemon/PokemonIconSprite";
import { TypeChip } from "../PbsEntityEditor/shared/TypeChip";
import { SearchSheet } from "../shared/SearchSheet";
import "./TeamBuilder.css";

const STATS = [["hp", "HP"], ["atk", "Attack"], ["def", "Defence"], ["spa", "Sp. Atk"], ["spd", "Sp. Def"], ["spe", "Speed"]] as const;
const tidy = (id: string) => id.charAt(0) + id.slice(1).toLowerCase().replaceAll("_", " ");
const number = (text: string, least: number, most: number) => Math.min(most, Math.max(least, Math.floor(Number(text)) || least));

type Picking = { what: "species" | "heldItem" | "ball" } | { what: "move"; slot: number } | null;

/** Six places for Pokémon. Tap one to change it. */
export function TeamBuilder({ projectPath, data, team, baseMoney, onChange }: {
  projectPath: string; data: BattleData | null; team: readonly TrainerPokemon[]; baseMoney?: number; onChange: (team: TrainerPokemon[]) => void;
}) {
  const [at, setAt] = useState(0);
  const [picking, setPicking] = useState<Picking>(null);
  const chosen = Math.min(at, team.length - 1), member = team[chosen] as TrainerPokemon | undefined;
  const nameOf = (id: string) => data?.pokemon.find((one) => one.id === id)?.name ?? id;
  const change = (part: Partial<TrainerPokemon>) => onChange(team.map((one, index) => index === chosen ? { ...one, ...part } : one));
  const add = (entry: TrainerPokemon) => { onChange([...team, entry]); setAt(team.length); };
  const move = (by: 1 | -1) => {
    const next = [...team];
    [next[chosen], next[chosen + by]] = [next[chosen + by], next[chosen]];
    onChange(next);
    setAt(chosen + by);
  };
  const level = team.at(-1)?.level ?? 5;
  const worries = data ? fears(team, data) : [];
  return (
    <div className="team-builder">
      <div className="team-slots" role="group" aria-label="Team">
        {team.map((one, index) => (
          <button key={index} type="button" aria-pressed={index === chosen} onClick={() => setAt(index)}>
            {one.species ? <PokemonIconSprite projectPath={projectPath} id={one.species} size={48} /> : <span className="team-empty" aria-hidden="true">?</span>}
            <strong>{one.nickname || (one.species ? nameOf(one.species) : "Choose")}</strong><small>Lv. {one.level}{one.shiny || one.superShiny ? " ★" : ""}</small>
          </button>
        ))}
        {team.length < 6 && <button type="button" className="team-add" aria-label="Add Pokémon" onClick={() => { add({ species: "", level, moves: [] }); setPicking({ what: "species" }); }}><span aria-hidden="true">+</span></button>}
      </div>
      {team.length > 0 && (worries.length > 0 || baseMoney !== undefined) && (
        <p className="team-about">
          {baseMoney !== undefined && <span>Winning pays ${reward(team, baseMoney).toLocaleString()}.</span>}
          {worries.length > 0 && <span className="team-fears">Watch out for {worries.slice(0, 5).map(({ type }) => <TypeChip key={type} typeId={type} />)}</span>}
        </p>
      )}
      {member && <Member key={chosen} projectPath={projectPath} data={data} member={member} onChange={change} onPick={setPicking} buttons={<>
        <button type="button" disabled={chosen === 0} aria-label="Send out earlier" onClick={() => move(-1)}>←</button>
        <button type="button" disabled={chosen === team.length - 1} aria-label="Send out later" onClick={() => move(1)}>→</button>
        <button type="button" disabled={team.length > 5} onClick={() => add(structuredClone(member))}>Copy</button>
        <button type="button" className="is-danger" onClick={() => { onChange(team.filter((_, index) => index !== chosen)); setAt(Math.max(0, chosen - 1)); }}>Remove</button>
      </>} />}
      {picking && member && <Picker data={data} member={member} picking={picking} onChange={change} onClose={() => setPicking(null)} />}
    </div>
  );
}

function Picker({ data, member, picking, onChange, onClose }: {
  data: BattleData | null; member: TrainerPokemon; picking: NonNullable<Picking>; onChange: (part: Partial<TrainerPokemon>) => void; onClose: () => void;
}) {
  const clean = (text: string) => text.trim().toUpperCase().replace(/[^A-Z0-9_]/g, "");
  const { what } = picking;
  const species = data && speciesOf(data, member);
  let title = "Choose a Pokémon", records: { id: string; name: string }[] = data?.pokemon ?? [];
  let give = (id: string) => onChange({ species: id, form: undefined, ability: undefined, abilityIndex: undefined, moves: [] });
  if (what === "heldItem") { title = "Choose what it holds"; records = data?.items ?? []; give = (id) => onChange({ heldItem: id }); }
  else if (what === "ball") { title = "Choose its ball"; records = (data?.items ?? []).filter(({ flags, id }) => flags.includes("PokeBall") || /BALL$/.test(id)); give = (id) => onChange({ ball: id }); }
  else if (what === "move") {
    title = "Choose a move";
    const moves = new Map(data?.moves.map((one) => [one.id, one]));
    const label = (id: string, how: string) => {
      const found = moves.get(id);
      return { id, name: `${found?.name ?? id} · ${found ? `${tidy(found.type)}${found.power > 1 ? ` ${found.power}` : found.category === "Status" ? " status" : ""} · ` : ""}${how}` };
    };
    const own = species ? movesFor(species) : [], known = new Set(own.map(({ move }) => move));
    records = [...own.map(({ move, how }) => label(move, how)), ...(data?.moves ?? []).filter(({ id }) => !known.has(id)).map(({ id }) => label(id, "Can’t learn it"))].filter(({ id }) => !member.moves.includes(id));
    give = (id) => { const next = [...member.moves]; next[picking.slot] = id; onChange({ moves: next.filter(Boolean) }); };
  }
  return <SearchSheet title={title} items={records.map(({ name }, id) => ({ id, name }))} value={-1} digits={0} onClose={onClose}
    onCustom={(text) => { const id = clean(text); if (id) { give(id); onClose(); } }} onPick={(index) => { give(records[index].id); onClose(); }} />;
}

function Member({ projectPath, data, member, buttons, onChange, onPick }: {
  projectPath: string; data: BattleData | null; member: TrainerPokemon; buttons: React.ReactNode;
  onChange: (part: Partial<TrainerPokemon>) => void; onPick: (picking: Picking) => void;
}) {
  const [typed, setTyped] = useState<string | null>(null);
  const species = data && speciesOf(data, member), plain = data?.pokemon.find(({ id }) => id === member.species);
  const moves = new Map(data?.moves.map((one) => [one.id, one]));
  const usual = species ? usualMoves(species, member.level) : [];
  const itemName = (id: string) => data?.items.find((one) => one.id === id)?.name ?? id;
  const abilityName = (id: string) => data?.abilities.find((one) => one.id === id)?.name ?? id;
  const abilities = species ? [...new Set([...species.abilities, ...(species.hiddenAbility ? [species.hiddenAbility] : [])])] : [];
  const level = (next: number) => { setTyped(null); onChange({ level: number(String(next), 1, 100) }); };
  const spread = (key: "ivs" | "evs", label: string, most: number) => {
    const value: BaseStats | undefined = member[key];
    return (
      <div className="team-spread">
        <span className="team-label">{label}</span>
        <button type="button" aria-pressed={!value} onClick={() => onChange({ [key]: undefined })}>Usual</button>
        <button type="button" aria-pressed={!!value} onClick={() => { if (!value) onChange({ [key]: key === "ivs" ? { hp: 31, atk: 31, def: 31, spa: 31, spd: 31, spe: 31 } : { hp: 0, atk: 0, def: 0, spa: 0, spd: 0, spe: 0 } }); }}>Set</button>
        {value && <div>{STATS.map(([stat, name]) => <label key={stat}><span>{name}</span><input type="number" inputMode="numeric" min={0} max={most} value={value[stat]} onChange={(event) => onChange({ [key]: { ...value, [stat]: number(event.target.value, 0, most) } })} /></label>)}</div>}
      </div>
    );
  };
  return (
    <div className="team-member">
      <button type="button" className="team-species" onClick={() => onPick({ what: "species" })}>
        {member.species ? <PokemonIconSprite projectPath={projectPath} id={member.species} size={56} /> : <span className="team-empty" aria-hidden="true">?</span>}
        <span><strong>{plain?.name ?? (member.species || "Choose a Pokémon")}</strong>
          {species && <span className="team-types"><TypeChip typeId={species.type1} />{species.type2 && <TypeChip typeId={species.type2} />}</span>}</span><span aria-hidden="true">▾</span>
      </button>
      <div className="team-level">
        <span className="team-label">Level</span>
        <button type="button" aria-label="One level lower" disabled={member.level <= 1} onClick={() => level(member.level - 1)}>−</button>
        <input type="number" inputMode="numeric" aria-label="Level" min={1} max={100} value={typed ?? member.level} onBlur={() => setTyped(null)}
          onChange={(event) => { setTyped(event.target.value); if (Number(event.target.value) >= 1) onChange({ level: number(event.target.value, 1, 100) }); }} />
        <button type="button" aria-label="One level higher" disabled={member.level >= 100} onClick={() => level(member.level + 1)}>+</button>
        <input type="range" aria-label="Level bar" min={1} max={100} value={member.level} onChange={(event) => level(Number(event.target.value))} />
      </div>
      <div className="team-moves">
        <span className="team-label">Moves</span>
        <span className="team-hint">{member.moves.length ? "" : "Its usual ones at this level. Tap one to choose."}</span>
        {member.moves.length > 0 && <button type="button" className="team-link" onClick={() => onChange({ moves: [] })}>Use its usual moves</button>}
        <div>{[0, 1, 2, 3].map((slot) => {
          const id = member.moves.length ? member.moves[slot] : usual[slot], found = id ? moves.get(id) : undefined;
          return (
            <button key={slot} type="button" className={member.moves.length ? "" : "is-usual"} aria-label={`Move ${slot + 1}: ${found?.name ?? id ?? "none"}`} onClick={() => {
              // Choosing one keeps the other usual ones.
              if (!member.moves.length && usual.length) onChange({ moves: usual });
              onPick({ what: "move", slot });
            }}><strong>{found?.name ?? id ?? "None"}</strong>{found && <TypeChip typeId={found.type} />}</button>
          );
        })}</div>
      </div>
      <div className="team-pair">
        <div><span className="team-label">Holds</span><div className="team-choice"><button type="button" onClick={() => onPick({ what: "heldItem" })}>{member.heldItem ? itemName(member.heldItem) : "Nothing"}</button>
          {member.heldItem && <button type="button" aria-label="Hold nothing" onClick={() => onChange({ heldItem: undefined })}>×</button>}</div></div>
        <label><span className="team-label">Ability</span><select value={member.ability ?? (member.abilityIndex === undefined ? "" : `#${member.abilityIndex}`)} onChange={(event) => {
          const { value } = event.target;
          onChange(value.startsWith("#") ? { abilityIndex: Number(value.slice(1)), ability: undefined } : { ability: value || undefined, abilityIndex: undefined });
        }}>
          <option value="">Usual</option>{abilities.map((id) => <option key={id} value={id}>{abilityName(id)}{id === species?.hiddenAbility && !species.abilities.includes(id) ? " (hidden)" : ""}</option>)}
          {member.ability && !abilities.includes(member.ability) && <option value={member.ability}>{abilityName(member.ability)}</option>}
          {member.abilityIndex !== undefined && <option value={`#${member.abilityIndex}`}>{["First", "Second", "Hidden"][member.abilityIndex] ?? `Number ${member.abilityIndex + 1}`}</option>}
        </select></label>
      </div>
      <details className="team-more"><summary>Nature, stats and more</summary>
        <div className="team-pair">
          <label><span className="team-label">Nature</span><select value={member.nature ?? ""} onChange={(event) => onChange({ nature: event.target.value || undefined })}><option value="">Usual</option>{[...NATURES, ...(member.nature && !(NATURES as readonly string[]).includes(member.nature) ? [member.nature] : [])].map((nature) => <option key={nature} value={nature}>{tidy(nature)}</option>)}</select></label>
          <label><span className="team-label">Gender</span><select value={member.gender ?? ""} onChange={(event) => onChange({ gender: event.target.value || undefined })}><option value="">Usual</option>{[...new Set(["male", "female", ...(member.gender ? [member.gender] : [])])].map((one) => <option key={one} value={one}>{tidy(one)}</option>)}</select></label>
          <label><span className="team-label">Nickname</span><input type="text" value={member.nickname ?? ""} placeholder="None" maxLength={12} onChange={(event) => onChange({ nickname: event.target.value || undefined })} /></label>
          <div><span className="team-label">Ball</span><div className="team-choice"><button type="button" onClick={() => onPick({ what: "ball" })}>{member.ball ? itemName(member.ball) : "Usual"}</button>
            {member.ball && <button type="button" aria-label="Use the usual ball" onClick={() => onChange({ ball: undefined })}>×</button>}</div></div>
          <label><span className="team-label">Form</span>{plain?.forms.length && (member.form === undefined || plain.forms.some(({ formNumber }) => formNumber === member.form)) ? <select value={member.form ?? ""} onChange={(event) => onChange({ form: event.target.value === "" ? undefined : Number(event.target.value) })}><option value="">Usual</option>{plain.forms.map(({ formNumber, formName }) => <option key={formNumber} value={formNumber}>{formName || `Form ${formNumber}`}</option>)}</select>
            : <input type="number" inputMode="numeric" min={0} value={member.form ?? ""} placeholder="Usual" onChange={(event) => onChange({ form: event.target.value === "" ? undefined : number(event.target.value, 0, 999) })} />}</label>
          <label><span className="team-label">Friendship</span><input type="number" inputMode="numeric" min={0} max={255} value={member.happiness ?? ""} placeholder="Usual" onChange={(event) => onChange({ happiness: event.target.value === "" ? undefined : number(event.target.value, 0, 255) })} /></label>
        </div>
        <div className="team-checks">{([["shiny", "Shiny"], ["superShiny", "Super shiny"], ["shadow", "Shadow Pokémon"]] as const).map(([key, label]) => <button key={key} type="button" aria-pressed={!!member[key]} onClick={() => onChange({ [key]: member[key] ? undefined : true })}>{label}</button>)}</div>
        {spread("ivs", "IVs", 31)}{spread("evs", "EVs", 252)}
      </details>
      <div className="team-buttons">{buttons}</div>
    </div>
  );
}
