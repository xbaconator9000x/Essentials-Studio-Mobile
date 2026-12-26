import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { useBackToClose } from "../../hooks/useBackToClose";
import { confirmEditor } from "../../services/editorDialog";
import { idFrom, readDexes, savePokemonData, whatIsWrong, type Dex, type NewPokemon } from "../../services/newPokemon";
import { readPbsFiles } from "../../services/pbsFiles";
import { battlePositions } from "../../services/pokemonArt";
import { Amount, Check, Choice, Options, RecordSheet, Row, Words } from "../EventMaker/fields";
import { useMakerProject } from "../EventMaker/useMakerProject";
import { usePbsEntityContext } from "./PbsEntityContext";
import { noArt, saveArt } from "../../services/pokemonArtFiles";
import { PokemonPictures } from "./panels/pokemon/PokemonPictures";
import "../EventMaker/EventMaker.css";
import "./NewPokemonScreen.css";

const empty: NewPokemon = { id: "", name: "", type1: "NORMAL", type2: "", category: "", pokedex: "", base: "", from: null, dexes: [] };

/** A Pokémon of the person's own, in one go: who it is, its pictures, and where it belongs. */
export function NewPokemonScreen({ onDone, onClose }: { onDone: (id: string) => void; onClose: () => void }) {
  const { projectPath, pbsIndex } = usePbsEntityContext();
  const [pokemon, setPokemon] = useState(empty);
  const [ownId, setOwnId] = useState(false);
  const [art, setArt] = useState(noArt);
  const [dexes, setDexes] = useState<Dex[]>([]);
  const [picking, setPicking] = useState<"base" | "from" | "item" | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const { records, need } = useMakerProject(projectPath);
  const taken = useMemo(() => pbsIndex.get("pokemon.txt") ?? [], [pbsIndex]);
  const types = pbsIndex.get("types.txt") ?? [];
  useEffect(() => { need("pokemon"); need("items"); }, [need]);
  useEffect(() => {
    readPbsFiles(projectPath, ["regional_dexes"]).then(([[file]]) => setDexes(file ? readDexes(file.text) : []), () => {});
  }, [projectPath]);

  const change = (part: Partial<NewPokemon>) => { setProblem(null); setPokemon((before) => ({ ...before, ...part })); };
  const close = async () => {
    if (busy) return;
    if ((pokemon.name || art.cry || Object.keys(art.pictures).length) && !await confirmEditor("Leave without adding this Pokémon?")) return;
    onClose();
  };
  useBackToClose(() => void close(), true);

  const nameOf = (id: string) => records.pokemon?.find((record) => record.id === id)?.name ?? id;
  const { from } = pokemon;
  const wrong = whatIsWrong(pokemon, taken) ?? (art.pictures.front ? null : "Choose its front picture");
  const add = async () => {
    setBusy(true);
    setProblem(null);
    try {
      const { front = null, back = null } = art.pictures;
      // Its data first: a mistake there leaves no stray pictures behind.
      await savePokemonData(projectPath, pokemon, battlePositions(front && front.pixels, back && back.pixels));
      await saveArt(projectPath, pokemon.id, art);
      onDone(pokemon.id);
    } catch (cause) {
      setProblem(cause instanceof Error ? cause.message : String(cause));
      setBusy(false);
    }
  };

  return createPortal(
    <div className="event-maker new-pokemon" role="dialog" aria-modal="true" aria-label="New Pokémon">
      <header>
        <button type="button" aria-label="Close new Pokémon" disabled={busy} onClick={() => void close()}>×</button>
        <div><h2>New Pokémon</h2></div>
      </header>
      <div className="event-maker-body">
        <label className="event-maker-row"><span className="event-maker-label">Name</span>
          <input type="text" value={pokemon.name} onChange={(event) => change({ name: event.target.value, ...(ownId ? {} : { id: idFrom(event.target.value) }) })} /></label>
        <label className="event-maker-row"><span className="event-maker-label">ID</span>
          <input type="text" value={pokemon.id} autoCapitalize="characters" autoCorrect="off" spellCheck={false}
            onChange={(event) => { setOwnId(true); change({ id: event.target.value.trim() }); }} />
          <small>What scripts and files call it.</small></label>
        <Row label="Pictures" hint="Choose the front, and the rest is made from it until you choose your own. A plain background is taken away.">
          <PokemonPictures projectPath={projectPath} id={null} art={art} complete onChange={setArt} />
        </Row>
        <Row label="Start from" hint="It gets this Pokémon’s stats, moves and abilities, which you can change afterwards.">
          <Choice value={pokemon.base && nameOf(pokemon.base)} empty="Choose a Pokémon" onClick={() => setPicking("base")} />
        </Row>
        <div className="new-pokemon-types">
          {([["type1", "Type"], ["type2", "Second type"]] as const).map(([key, label]) => (
            <label key={key} className="event-maker-row"><span className="event-maker-label">{label}</span>
              <select value={pokemon[key]} onChange={(event) => change({ [key]: event.target.value })}>
                {key === "type2" && <option value="">None</option>}
                {types.map((type) => <option key={type} value={type}>{type.charAt(0) + type.slice(1).toLowerCase()}</option>)}
              </select></label>
          ))}
        </div>
        <Check label="Evolves from another Pokémon" checked={from !== null} onChange={(on) => change({ from: on ? { species: "", method: "Level", level: 16, item: "" } : null })} />
        {from && (
          <>
            <Row label="Evolves from"><Choice value={from.species && nameOf(from.species)} empty="Choose a Pokémon" onClick={() => setPicking("from")} /></Row>
            <Row label="By">
              <Options label="By" value={from.method} options={[["Level", "Level"], ["Item", "Item"], ["Happiness", "Friendship"]]} onChange={(method) => change({ from: { ...from, method } })} />
            </Row>
            {from.method === "Level" && <Row label="Level"><Amount label="Level" value={from.level} most={100} onChange={(level) => change({ from: { ...from, level } })} /></Row>}
            {from.method === "Item" && <Row label="Item"><Choice value={from.item && (records.items?.find(({ id }) => id === from.item)?.name ?? from.item)} empty="Choose an item" onClick={() => setPicking("item")} /></Row>}
          </>
        )}
        <label className="event-maker-row"><span className="event-maker-label">Category</span>
          <input type="text" value={pokemon.category} placeholder="Moonlight" onChange={(event) => change({ category: event.target.value })} />
          <small>The game adds the word Pokémon after it.</small></label>
        <Words label="Pokédex entry" optional value={pokemon.pokedex} onChange={(pokedex) => change({ pokedex })} />
        {dexes.length > 0 && (
          <Row label="Add to" hint="Every Pokémon is in the National Pokédex.">
            {dexes.map(({ number, species }) => (
              <Check key={number} label={`Regional Pokédex ${number + 1} (${species.length} Pokémon)`} checked={pokemon.dexes.includes(number)}
                onChange={(on) => change({ dexes: on ? [...pokemon.dexes, number] : pokemon.dexes.filter((one) => one !== number) })} />
            ))}
          </Row>
        )}
      </div>
      <footer>
        {(problem || (wrong && pokemon.name)) && <p role={problem ? "alert" : "status"}>{problem ?? wrong}</p>}
        <button type="button" className="is-main" disabled={busy || wrong !== null} onClick={() => void add()}>{busy ? "Adding…" : "Add to the game"}</button>
      </footer>
      {picking && (
        <RecordSheet kind={picking === "item" ? "items" : "pokemon"} records={records[picking === "item" ? "items" : "pokemon"]} onClose={() => setPicking(null)} onPick={(id) => {
          if (picking === "base") change({ base: id });
          else if (from) change({ from: picking === "from" ? { ...from, species: id } : { ...from, item: id }, ...(picking === "from" && !pokemon.base ? { base: id } : {}) });
          setPicking(null);
        }} />
      )}
    </div>, document.body);
}
