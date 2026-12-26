import { useEffect, useMemo, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import type { MapInfo, RpgEvent } from "../../types";
import { useBackToClose } from "../../hooks/useBackToClose";
import {
  findCharacter, makeEvent, makeWayBack, speciesCharacter, trainerCharacter, trainerType, whyNot,
  type MakerKind, type MakerPlan, type MakerProject, type Movement, type Place,
} from "../../services/eventMaker/makers";
import { loadMapEvents } from "../../services/tauriApi";
import { MapPositionSheet } from "../EventEditor/MapPositionSheet";
import { AssetSheet } from "../shared/AssetSheet";
import { CharacterFrame } from "../shared/CharacterFrame";
import { SearchSheet } from "../shared/SearchSheet";
import { useMakerProject, type RecordBase } from "./useMakerProject";
import "./EventMaker.css";

/** An event to put on a map. The second one, if any, is the way back. */
export interface MadeEvents { event: RpgEvent; back?: { place: Place; event: RpgEvent } }

interface Props {
  projectPath: string;
  mapInfos: Record<number, MapInfo>;
  at: Place;
  /** Puts the events in the project. Throws a message to show if it cannot. */
  onMake: (made: MadeEvents, tryIt: boolean) => Promise<void>;
  onBlank: () => void;
  onClose: () => void;
}

const KINDS: readonly (readonly [MakerKind, string, string])[] = [
  ["person", "Person", "Talks, and can give a present"],
  ["trainer", "Trainer", "Spots the player and battles"],
  ["door", "Door", "Into a building and back out"],
  ["stairs", "Stairs or exit", "Step on it to change map"],
  ["item", "Item", "On the ground or hidden"],
  ["sign", "Sign", "Read by pressing A"],
  ["nurse", "Nurse", "Heals the player's Pokémon"],
  ["shop", "Shop", "Sells what you choose"],
  ["pokemon", "Wild Pokémon", "Stands there until battled"],
  ["gift", "Gift Pokémon", "Someone offers a Pokémon"],
  ["pc", "Storage PC", "Pokémon and item storage"],
  ["berry", "Berry patch", "Soil to plant berries in"],
  ["tree", "Small tree", "Cleared with Cut"],
  ["rock", "Cracked rock", "Broken with Rock Smash"],
  ["boulder", "Boulder", "Pushed with Strength"],
];

function firstPlan(kind: MakerKind, project: MakerProject): MakerPlan {
  const picture = (what: Parameters<typeof findCharacter>[1]) => findCharacter(project.characters, what);
  const someone = { sprite: picture("person"), facing: 2 };
  switch (kind) {
    case "person": return { kind, ...someone, movement: "still", text: "", item: "", quantity: 1, after: "" };
    case "trainer": return { kind, ...someone, trainer: "", sight: 4, before: "", after: "" };
    case "door": return { kind, sprite: picture("door"), to: { mapId: 0, x: 0, y: 0 } };
    case "stairs": return { kind, facing: 0, to: { mapId: 0, x: 0, y: 0 } };
    case "item": return { kind, item: "", quantity: 1, hidden: false };
    case "sign": return { kind, text: "" };
    case "shop": return { kind, ...someone, sprite: picture("clerk") || someone.sprite, items: [] };
    case "nurse": return { kind, ...someone, sprite: picture("nurse") || someone.sprite };
    case "pokemon": return { kind, sprite: "", facing: 2, species: "", level: 20, text: "" };
    case "gift": return { kind, ...someone, species: "", level: 5, text: "", after: "" };
    case "tree": case "rock": case "boulder": return { kind, sprite: picture(kind) };
    default: return { kind };
  }
}

/** The game's own picture for a kind of event, where it has one. */
function cardPicture(kind: MakerKind, project: MakerProject): string {
  if (kind === "item") return findCharacter(project.characters, "ball");
  if (kind === "trainer") return trainerCharacter(project.characters, "CAMPER") || trainerCharacter(project.characters, "YOUNGSTER");
  if (kind === "gift") return "";
  const plan = firstPlan(kind, project);
  return "sprite" in plan ? plan.sprite : "";
}

/** Makes a complete, working event from a short form. */
export function EventMaker({ projectPath, mapInfos, at, onMake, onBlank, onClose }: Props) {
  const { project, records, need } = useMakerProject(projectPath);
  const [plan, setPlan] = useState<MakerPlan | null>(null);
  const [picking, setPicking] = useState<"sprite" | "to" | "back" | RecordBase | null>(null);
  const [wayBack, setWayBack] = useState(true);
  const [back, setBack] = useState<Place | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  useBackToClose(() => { if (busy) return; if (plan) { setPlan(null); setProblem(null); } else onClose(); });

  const change = (part: Partial<MakerPlan>) => { setProblem(null); setPlan((before) => before && { ...before, ...part } as MakerPlan); };
  const choose = (kind: MakerKind) => {
    if (!project) return;
    setPlan(firstPlan(kind, project));
    setWayBack(true);
    setBack(null);
  };
  const base = plan?.kind === "trainer" ? "trainers" : plan?.kind === "pokemon" || plan?.kind === "gift" ? "pokemon"
    : plan?.kind === "item" || plan?.kind === "shop" || plan?.kind === "person" ? "items" : null;
  useEffect(() => { if (base) need(base); }, [base, need]);

  // The way out goes just below where a door leads, or where stairs lead. A map too short for that needs a choice.
  const travels = plan?.kind === "door" || plan?.kind === "stairs";
  const to = travels ? plan.to : null;
  const isDoor = plan?.kind === "door";
  const { mapId, x: atX, y: atY } = at;
  useEffect(() => {
    if (!to?.mapId) return;
    let current = true;
    const spot = { ...to, y: to.y + (isDoor ? 1 : 0) };
    void loadMapEvents(projectPath, to.mapId).then(({ height, events }) => {
      if (current) setBack(spot.y < height && ![...events, ...(spot.mapId === mapId ? [{ x: atX, y: atY }] : [])].some(({ x, y }) => x === spot.x && y === spot.y) ? spot : null);
    }, () => { if (current) setBack(null); });
    return () => { current = false; };
  }, [projectPath, to, isDoor, mapId, atX, atY]);

  const names = useMemo(() => new Map(Object.values(records).flat().map(({ id, name }) => [id, name])), [records]);
  const nameOf = (id: string) => names.get(id) ?? id;
  const missing = !plan ? null : whyNot(plan) ?? (travels && wayBack && !back ? "Choose where the way back is" : null);

  const finish = async (tryIt: boolean) => {
    if (!plan || !project || missing) return;
    setBusy(true);
    setProblem(null);
    try {
      await onMake({
        event: makeEvent(plan, project),
        back: travels && wayBack && back ? { place: back, event: makeWayBack(plan, at) } : undefined,
      }, tryIt);
    } catch (cause) {
      setProblem(cause instanceof Error ? cause.message : String(cause));
      setBusy(false);
    }
  };

  const pick = (kind: RecordBase, id: string) => {
    setPicking(null);
    if (!plan || !project) return;
    if (plan.kind === "shop") { if (!plan.items.includes(id)) change({ items: [...plan.items, id] }); }
    else if (kind === "items") change({ item: id });
    else if (kind === "trainers") {
      change({ trainer: id, sprite: trainerCharacter(project.characters, trainerType(id)) || (plan.kind === "trainer" ? plan.sprite : "") });
    } else if (plan.kind === "pokemon") change({ species: id, sprite: speciesCharacter(project.characters, id) || plan.sprite, text: plan.text || `${nameOf(id)}!` });
    else change({ species: id, ...(plan.kind === "gift" && !plan.text ? { text: `Would you like this ${nameOf(id)}?` } : {}) });
  };

  const place = (where: Place) => `${mapInfos[where.mapId]?.name ?? `Map ${where.mapId}`}, tile ${where.x}, ${where.y}`;
  const title = plan ? KINDS.find(([kind]) => kind === plan.kind)![1] : "New event";

  return createPortal(
    <div className="event-maker-backdrop">
      <div className="event-maker" role="dialog" aria-modal="true" aria-label={title}>
        <header>
          <button type="button" aria-label={plan ? "Back to all kinds" : "Close"} disabled={busy}
            onClick={() => { if (plan) { setPlan(null); setProblem(null); } else onClose(); }}>{plan ? "‹" : "×"}</button>
          <div><h2>{title}</h2><small>{place(at)}</small></div>
        </header>

        {!plan && (
          <div className="event-maker-body">
            <div className="event-maker-kinds">
              {KINDS.map(([kind, name, about]) => (
                <button key={kind} type="button" disabled={!project} onClick={() => choose(kind)}>
                  <span className="event-maker-kind"><strong>{name}</strong><span>{about}</span></span>
                  {project && cardPicture(kind, project) && <CharacterFrame projectPath={projectPath} name={cardPicture(kind, project)} size={36} />}
                </button>
              ))}
              <button type="button" className="event-maker-blank" onClick={onBlank}>
                <span className="event-maker-kind"><strong>Blank event</strong><span>Start from nothing</span></span></button>
            </div>
          </div>
        )}

        {plan && project && (
          <>
            <div className="event-maker-body">
              {"sprite" in plan && (
                <Row label="Picture">
                  <button type="button" className="event-maker-picture" aria-label={`Picture: ${plan.sprite || "none"}`} onClick={() => setPicking("sprite")}>
                    <CharacterFrame projectPath={projectPath} name={plan.sprite} facing={"facing" in plan ? plan.facing : 2} size={48} />
                    <span>{plan.sprite || "None"}</span>
                  </button>
                </Row>
              )}
              {plan.kind === "trainer" && (
                <Row label="Trainer" hint="Add trainers and their teams in Game data.">
                  <Choice value={plan.trainer && nameOf(plan.trainer)} empty="Choose a trainer" onClick={() => setPicking("trainers")} />
                </Row>
              )}
              {(plan.kind === "pokemon" || plan.kind === "gift") && (
                <Row label="Pokémon">
                  <div className="event-maker-pair">
                    <Choice value={plan.species && nameOf(plan.species)} empty="Choose a Pokémon" onClick={() => setPicking("pokemon")} />
                    <Amount label="Level" value={plan.level} most={100} onChange={(level) => change({ level })} />
                  </div>
                </Row>
              )}
              {"facing" in plan && plan.kind !== "stairs" && (
                <Row label="Facing">
                  <Options label="Facing" value={plan.facing} options={[[2, "Down"], [4, "Left"], [6, "Right"], [8, "Up"]]} onChange={(facing) => change({ facing })} />
                </Row>
              )}
              {plan.kind === "person" && (
                <>
                  <Row label="Movement">
                    <Options<Movement> label="Movement" value={plan.movement} onChange={(movement) => change({ movement })}
                      options={[["still", "Stands still"], ["looks", "Looks around"], ["wanders", "Wanders"]]} />
                  </Row>
                  <Words label="Says" value={plan.text} onChange={(text) => change({ text })} />
                  <Row label="Gives">
                    <div className="event-maker-pair">
                      <Choice value={plan.item && nameOf(plan.item)} empty="Nothing" onClick={() => setPicking("items")} />
                      {plan.item && <Amount label="How many" value={plan.quantity} most={99} onChange={(quantity) => change({ quantity })} />}
                      {plan.item && <button type="button" aria-label="Give nothing" onClick={() => change({ item: "" })}>×</button>}
                    </div>
                  </Row>
                  {plan.item && <Words label="Says afterwards" optional value={plan.after} onChange={(after) => change({ after })} />}
                </>
              )}
              {plan.kind === "trainer" && (
                <>
                  <Row label="Sees the player from">
                    <Options label="Sees the player from" value={plan.sight} onChange={(sight) => change({ sight })}
                      options={[[0, "Never"], [2, "2 tiles"], [4, "4 tiles"], [6, "6 tiles"]]} />
                  </Row>
                  <Words label="Before the battle" value={plan.before} onChange={(before) => change({ before })} />
                  <Words label="After losing" value={plan.after} optional onChange={(after) => change({ after })} />
                </>
              )}
              {(plan.kind === "sign" || plan.kind === "pokemon") && (
                <Words label={plan.kind === "sign" ? "Says" : "Cries out"} optional={plan.kind !== "sign"} value={plan.text} onChange={(text) => change({ text })} />
              )}
              {plan.kind === "gift" && (
                <>
                  <Words label="Asks" value={plan.text} onChange={(text) => change({ text })} />
                  <Words label="Says afterwards" optional hint="Leave this empty and they are gone once the Pokémon is taken." value={plan.after} onChange={(after) => change({ after })} />
                </>
              )}
              {plan.kind === "item" && (
                <>
                  <Row label="Item">
                    <div className="event-maker-pair">
                      <Choice value={plan.item && nameOf(plan.item)} empty="Choose an item" onClick={() => setPicking("items")} />
                      <Amount label="How many" value={plan.quantity} most={99} onChange={(quantity) => change({ quantity })} />
                    </div>
                  </Row>
                  <Check label="Hidden" hint="Nothing shows. An Itemfinder can still find it." checked={plan.hidden} onChange={(hidden) => change({ hidden })} />
                </>
              )}
              {plan.kind === "shop" && (
                <Row label="For sale" hint="Prices come from each item in Game data.">
                  <ul className="event-maker-goods">
                    {plan.items.map((item) => (
                      <li key={item}><span>{nameOf(item)}</span>
                        <button type="button" aria-label={`Remove ${nameOf(item)}`} onClick={() => change({ items: plan.items.filter((one) => one !== item) })}>×</button></li>
                    ))}
                  </ul>
                  <button type="button" className="event-maker-add" onClick={() => setPicking("items")}>+ Add an item</button>
                </Row>
              )}
              {travels && (
                <>
                  <Row label="Leads to"><Choice value={plan.to.mapId ? place(plan.to) : ""} empty="Choose a place" onClick={() => setPicking("to")} /></Row>
                  <Check label="Make the way back too" checked={wayBack} onChange={setWayBack} />
                  {wayBack && plan.to.mapId > 0 && (
                    <Row label="Way back is at" hint={back ? undefined : "The usual spot is off the map or already has an event."}>
                      <Choice value={back ? place(back) : ""} empty="Choose a tile" onClick={() => setPicking("back")} />
                    </Row>
                  )}
                </>
              )}
              {plan.kind === "nurse" && <p className="event-maker-about">Offers to heal, then sends the player back here if they lose a battle.</p>}
              {plan.kind === "pc" && <p className="event-maker-about">Opens Pokémon storage, item storage and mail. Put it on the tile with the computer.</p>}
              {plan.kind === "berry" && <p className="event-maker-about">The player can plant, water and pick berries here.</p>}
              {(plan.kind === "tree" || plan.kind === "rock") && <p className="event-maker-about">It comes back when the player leaves the map and returns.</p>}
              {plan.kind === "boulder" && <p className="event-maker-about">The player can push it after using Strength.</p>}
            </div>
            <footer>
              {(problem || missing) && <p role={problem ? "alert" : "status"} className={problem ? "is-problem" : undefined}>{problem ?? missing}</p>}
              <button type="button" disabled={busy || missing !== null} onClick={() => void finish(true)}>Make and try it</button>
              <button type="button" className="is-main" disabled={busy || missing !== null} onClick={() => void finish(false)}>{busy ? "Making…" : "Make it"}</button>
            </footer>
          </>
        )}
      </div>

      {plan && project && picking === "sprite" && "sprite" in plan && (
        <AssetSheet title="Choose a picture" projectPath={projectPath} names={project.characters} value={plan.sprite} source={{ folder: "Characters" }}
          noneLabel="None" onPick={(sprite) => { change({ sprite }); setPicking(null); }} onClose={() => setPicking(null)} />
      )}
      {plan && (picking === "items" || picking === "pokemon" || picking === "trainers") && (
        <SearchSheet title={picking === "items" ? "Choose an item" : picking === "pokemon" ? "Choose a Pokémon" : "Choose a trainer"}
          items={(records[picking] ?? []).map(({ name }, id) => ({ id, name }))} value={-1} digits={0}
          onCustom={picking === "trainers" ? undefined : (text) => { const id = text.trim().toUpperCase().replace(/[^A-Z0-9_]/g, ""); if (id) pick(picking, id); }}
          onPick={(index) => pick(picking, records[picking]![index].id)} onClose={() => setPicking(null)} />
      )}
      {travels && picking === "to" && (
        <MapPositionSheet projectPath={projectPath} mapInfos={mapInfos} start={plan.to.mapId ? plan.to : { ...at }}
          onPick={(spot) => { change({ to: spot }); setPicking(null); }} onClose={() => setPicking(null)} />
      )}
      {travels && picking === "back" && (
        <MapPositionSheet projectPath={projectPath} mapInfos={mapInfos} fixedMap start={back ?? plan.to}
          onPick={(spot) => { setBack(spot); setPicking(null); }} onClose={() => setPicking(null)} />
      )}
    </div>,
    document.body,
  );
}

function Row({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return <div className="event-maker-row"><span className="event-maker-label">{label}</span>{children}{hint && <small>{hint}</small>}</div>;
}

function Choice({ value, empty, onClick }: { value: string; empty: string; onClick: () => void }) {
  return <button type="button" className={value ? "event-maker-choice" : "event-maker-choice is-empty"} onClick={onClick}><span>{value || empty}</span><span aria-hidden="true">▾</span></button>;
}

function Options<T extends string | number>({ label, value, options, onChange }: {
  label: string; value: T; options: readonly (readonly [T, string])[]; onChange: (value: T) => void;
}) {
  return (
    <div className="event-maker-options" role="group" aria-label={label}>
      {options.map(([option, name]) => <button key={option} type="button" aria-pressed={option === value} onClick={() => onChange(option)}>{name}</button>)}
    </div>
  );
}

function Words({ label, value, optional, hint, onChange }: { label: string; value: string; optional?: boolean; hint?: string; onChange: (text: string) => void }) {
  return (
    <label className="event-maker-row">
      <span className="event-maker-label">{label}{optional && <em> optional</em>}</span>
      <textarea rows={Math.min(6, Math.max(2, value.split("\n").length))} value={value} onChange={(event) => onChange(event.target.value)} />
      {(hint || value.includes("\n")) && <small>{hint ?? "Each line is its own message box."}</small>}
    </label>
  );
}

function Amount({ label, value, most, onChange }: { label: string; value: number; most: number; onChange: (value: number) => void }) {
  const [text, setText] = useState(String(value));
  const settle = () => { const next = Math.min(most, Math.max(1, Math.floor(Number(text)) || 1)); setText(String(next)); onChange(next); };
  return (
    <input type="number" inputMode="numeric" aria-label={label} title={label} min={1} max={most} value={text}
      onChange={(event) => {
        setText(event.target.value);
        const next = Math.floor(Number(event.target.value));
        if (next >= 1 && next <= most) onChange(next);
      }} onBlur={settle} />
  );
}

function Check({ label, hint, checked, onChange }: { label: string; hint?: string; checked: boolean; onChange: (checked: boolean) => void }) {
  return (
    <label className="event-maker-check">
      <span>{label}{hint && <small>{hint}</small>}</span>
      <input type="checkbox" checked={checked} onChange={(event) => onChange(event.target.checked)} />
    </label>
  );
}
