import { useEffect, useState } from "react";
import type { EventCommand, EventPage } from "../../types";
import { useBackToClose } from "../../hooks/useBackToClose";
import { confirmEditor } from "../../services/editorDialog";
import { summarizeCommand } from "../../services/eventCommands";
import { RECIPE_GROUPS, RECIPES, firstValues, recipeNeeds, usedSelfSwitches, type Recipe, type RecipeValue, type RecipeValues } from "../../services/recipes";
import { leansOn, pageCommands, readSnippets, receiveSnippet, shareSnippet, writeSnippets, type Snippet } from "../../services/snippets";
import { Amount, Check, Choice, CountRow, Options, RecordSheet, Row, Words } from "../EventMaker/fields";
import { useMakerProject, type RecordBase } from "../EventMaker/useMakerProject";
import { SearchSheet } from "../shared/SearchSheet";
import { TextPrompt } from "../shared/TextPrompt";
import { useCommandEditing } from "./commandContext";
import { toVisualBlocks } from "./parts/commandHelpers";
import "../EventMaker/EventMaker.css";
import "./RecipePicker.css";

export interface PieceTarget {
  onAdd: (commands: EventCommand[], page?: EventPage) => void;
  /** The commands being edited. */
  list: EventCommand[];
  /** Every page of the event, or nothing for a common event. */
  pages?: readonly EventPage[];
}
interface Props extends PieceTarget { onFilling: (filling: boolean) => void }

/** Rows that only close or continue another one. */
const QUIET = new Set([0, 404, 412, 413, 509, 604]);
const shownBlocks = (commands: EventCommand[]) => toVisualBlocks(commands).filter(({ cmd }) => !QUIET.has(cmd.code));

const RECORDS: readonly string[] = ["items", "pokemon", "trainers", "moves"];

/** The event itself, the player, or anyone else on the map. */
function Who({ label, value, onChange }: { label: string; value: number; onChange: (value: number) => void }) {
  const { mapEvents = [] } = useCommandEditing();
  const [choosing, setChoosing] = useState(false);
  return (
    <>
      <Options label={label} value={value > 0 ? 1 : value} options={[[0, "This event"], [-1, "The player"], ...(mapEvents.length ? [[1, "Someone else"] as const] : [])]}
        onChange={(next) => next === 1 ? setChoosing(true) : onChange(next)} />
      {value > 0 && <Choice value={mapEvents.find(({ id }) => id === value)?.name ?? `Event ${value}`} empty="" onClick={() => setChoosing(true)} />}
      {choosing && <SearchSheet title="Choose someone on this map" items={mapEvents} value={value} onPick={(id) => { onChange(id); setChoosing(false); }} onClose={() => setChoosing(false)} />}
    </>
  );
}

/** Ready-made pieces, filled in with a short form. */
export function RecipePicker({ onAdd, pages, onFilling }: Props) {
  const [open, setOpen] = useState<{ recipe: Recipe; values: RecipeValues } | null>(null);
  const [picking, setPicking] = useState<{ key: string; kind: RecordBase } | null>(null);
  const { projectPath } = useCommandEditing();
  const { project, records, need } = useMakerProject(projectPath ?? "");
  const used = usedSelfSwitches(pages ?? []);
  const recipe = open?.recipe;
  useEffect(() => { onFilling(Boolean(recipe)); return () => onFilling(false); }, [recipe, onFilling]);
  useEffect(() => { for (const { kind } of recipe?.fields ?? []) if (RECORDS.includes(kind)) need(kind as RecordBase); }, [recipe, need]);
  useBackToClose(() => setOpen(null), open !== null);

  if (!open || !recipe) {
    const offered = RECIPES.filter(({ eventOnly }) => pages || !eventOnly);
    return (
      <div className="event-maker recipe-picker">
        <div className="event-maker-body">
          {RECIPE_GROUPS.map((group) => (
            <section key={group}>
              <h4>{group}</h4>
              <div className="event-maker-kinds">
                {offered.filter((one) => one.group === group).map((one) => (
                  <button key={one.id} type="button" onClick={() => setOpen({ recipe: one, values: firstValues(one, used) })}>
                    <span className="event-maker-kind"><strong>{one.name}</strong><span>{one.about}</span></span>
                  </button>
                ))}
              </div>
            </section>
          ))}
        </div>
      </div>
    );
  }

  const { values } = open;
  const set = (key: string, value: RecipeValue) => setOpen({ recipe, values: { ...values, [key]: value } });
  const missing = recipeNeeds(recipe, values);
  return (
    <div className="event-maker recipe-picker">
      <button type="button" className="recipe-picker-back" onClick={() => setOpen(null)}><span aria-hidden="true">‹ </span>{recipe.name}</button>
      <div className="event-maker-body">
        {recipe.fields.filter((field) => !field.when || values[field.when]).map((field) => {
          const { key, label, kind, optional, hint } = field;
          const value = values[key];
          if (kind === "words") return <Words key={key} label={label} optional={optional} hint={hint} value={String(value)} onChange={(text) => set(key, text)} />;
          if (kind === "line") return (
            <label key={key} className="event-maker-row"><span className="event-maker-label">{label}</span>
              <input type="text" value={String(value)} onChange={(event) => set(key, event.target.value)} /></label>
          );
          if (kind === "check") return <Check key={key} label={label} hint={hint} checked={Boolean(value)} onChange={(on) => set(key, on)} />;
          if (kind === "amount") return <Row key={key} label={label} hint={hint}><Amount label={label} value={Number(value)} most={field.most!} onChange={(many) => set(key, many)} /></Row>;
          if (kind === "options") return <Row key={key} label={label} hint={hint}><Options label={label} value={value as string | number} options={field.options!} onChange={(next) => set(key, next)} /></Row>;
          if (kind === "who") return <Row key={key} label={label} hint={hint}><Who label={label} value={Number(value)} onChange={(next) => set(key, next)} /></Row>;
          if (kind === "count") return <CountRow key={key} projectPath={projectPath ?? ""} label={label} hint={hint} suggest={field.suggest ?? ""} value={Number(value)} onChange={(id) => set(key, id)} />;
          if (kind === "switch") return (
            <Row key={key} label={label} hint={used.includes(String(value)) ? `This event already uses ${String(value)} for something. ${hint ?? ""}` : hint}>
              <Options label={label} value={String(value)} options={["A", "B", "C", "D"].map((letter) => [letter, used.includes(letter) ? `${letter} (used)` : letter] as const)} onChange={(next) => set(key, next)} /></Row>
          );
          return (
            <Row key={key} label={label} hint={hint}>
              <Choice value={value ? records[kind]?.find(({ id }) => id === value)?.name ?? String(value) : ""} empty="Choose" onClick={() => setPicking({ key, kind })} />
            </Row>
          );
        })}
      </div>
      <footer>
        {missing && <p role="status">{missing}</p>}
        <button type="button" className="is-main" disabled={missing !== null || !project} onClick={() => {
          const { commands, page } = recipe.make(values, project!.oldScripts);
          onAdd(commands, page);
        }}>Add to event</button>
      </footer>
      {picking && <RecordSheet kind={picking.kind} records={records[picking.kind]} onPick={(id) => { set(picking.key, id); setPicking(null); }} onClose={() => setPicking(null)} />}
    </div>
  );
}

/** Asks for a name, then keeps the commands. */
export function SaveSnippet({ commands, onDone }: { commands: EventCommand[]; onDone: (message: string) => void }) {
  const { projectPath, mapId } = useCommandEditing();
  return <TextPrompt title="Save for later" label="Name" value="" action="Save" onClose={() => onDone("")} onSubmit={(name) => {
    const saved = writeSnippets([{ id: crypto.randomUUID(), name, project: projectPath ?? "", mapId, commands }, ...readSnippets()]);
    onDone(saved ? `“${name}” is saved under Insert, Yours.` : "There is no room left on this device. Delete a snippet you no longer need.");
  }} />;
}

/** Pieces the person saved from their own events, or was sent. */
export function SnippetPicker({ onAdd, list, onFilling }: Props) {
  const { projectPath, mapId, mapInfos, switchNames, variableNames } = useCommandEditing();
  const [snippets, setSnippets] = useState(readSnippets);
  const [openId, setOpenId] = useState<string | null>(null);
  const [mode, setMode] = useState<"save" | "rename" | "receive" | null>(null);
  const [received, setReceived] = useState("");
  const [note, setNote] = useState<{ text: string; bad?: boolean } | null>(null);
  const open = snippets.find(({ id }) => id === openId);
  useEffect(() => { onFilling(Boolean(open)); return () => onFilling(false); }, [open, onFilling]);
  useBackToClose(() => { setOpenId(null); setNote(null); }, Boolean(open));
  const keep = (next: Snippet[]) => {
    const kept = writeSnippets(next);
    if (kept) setSnippets(next); else setNote({ text: "There is no room left on this device.", bad: true });
    return kept;
  };
  const whole = pageCommands(list);

  if (open) {
    const { project, map } = leansOn(open.commands);
    const elsewhere = [...(open.project !== projectPath ? project : []), ...(open.project !== projectPath || open.mapId !== mapId ? map : [])];
    return (
      <div className="event-maker recipe-picker">
        <button type="button" className="recipe-picker-back" onClick={() => { setOpenId(null); setNote(null); }}><span aria-hidden="true">‹ </span>{open.name}</button>
        <div className="event-maker-body">
          {elsewhere.length > 0 && <p className="recipe-picker-warning">{open.project ? open.project === projectPath ? "Made on another map." : "Made in another project." : "Made by someone else."} It uses {elsewhere.join(", ")}. Check those are the right ones here.</p>}
          <ol className="recipe-picker-preview" aria-label="What it does">
            {shownBlocks(open.commands).map((block) => (
              <li key={block.rawIndex} style={{ paddingLeft: Math.min(block.cmd.indent, 6) * 14 }}>
                {block.kind === "multi" ? [block.cmd, ...block.contCmds].map(({ parameters }) => String(parameters[0] ?? "")).join("\n")
                  : summarizeCommand(block.cmd.code, block.cmd.parameters, mapInfos, switchNames, variableNames)}
              </li>
            ))}
          </ol>
          <div className="recipe-picker-actions">
            <button type="button" onClick={() => void navigator.clipboard.writeText(shareSnippet(open)).then(
              () => setNote({ text: "Copied. Paste it in a message to share it." }), () => setNote({ text: "This device did not allow copying.", bad: true }))}>Share</button>
            <button type="button" onClick={() => setMode("rename")}>Rename</button>
            <button type="button" onClick={() => void confirmEditor(`Delete “${open.name}”? Events made with it stay as they are.`).then((yes) => {
              if (yes && keep(snippets.filter(({ id }) => id !== open.id))) setOpenId(null);
            })}>Delete</button>
          </div>
          {note && <p role="status" className={note.bad ? "recipe-picker-warning" : "event-maker-about"}>{note.text}</p>}
        </div>
        <footer><button type="button" className="is-main" onClick={() => onAdd(open.commands)}>Add to event</button></footer>
        {mode === "rename" && <TextPrompt title="Rename" label="Name" value={open.name} action="Rename" onClose={() => setMode(null)}
          onSubmit={(name) => { keep(snippets.map((one) => one.id === open.id ? { ...one, name } : one)); setMode(null); }} />}
      </div>
    );
  }

  return (
    <div className="event-maker recipe-picker">
      <div className="event-maker-body">
        {note && <p role={note.bad ? "alert" : "status"} className={note.bad ? "recipe-picker-warning" : "event-maker-about"}>{note.text}</p>}
        {snippets.length === 0 && <p className="event-maker-about">Save a piece of an event here and use it again in any other. To save just one part, select it in the list, then choose Save for later.</p>}
        {snippets.length > 0 && <div className="event-maker-kinds">
          {snippets.map((snippet) => (
            <button key={snippet.id} type="button" onClick={() => { setNote(null); setOpenId(snippet.id); }}>
              <span className="event-maker-kind"><strong>{snippet.name}</strong>
                <span>{shownBlocks(snippet.commands).length === 1 ? "1 command" : `${shownBlocks(snippet.commands).length} commands`}{snippet.project && snippet.project !== projectPath ? ", another project" : ""}</span></span>
            </button>
          ))}
        </div>}
        <div className="recipe-picker-actions">
          <button type="button" disabled={!whole.length} onClick={() => setMode("save")}>Save this whole page</button>
          <button type="button" onClick={() => setMode(mode === "receive" ? null : "receive")}>Add one from text</button>
        </div>
        {mode === "receive" && (
          <div className="event-maker-row">
            <textarea aria-label="Snippet text" placeholder="Paste a snippet someone shared" rows={4} value={received} onChange={(event) => setReceived(event.target.value)} />
            <button type="button" className="event-maker-add" disabled={!received.trim()} onClick={() => {
              try {
                const snippet = receiveSnippet(received);
                if (keep([snippet, ...snippets])) { setReceived(""); setMode(null); setNote(null); setOpenId(snippet.id); }
              } catch (cause) { setNote({ text: (cause as Error).message, bad: true }); }
            }}>Look at it</button>
          </div>
        )}
      </div>
      {mode === "save" && <SaveSnippet commands={whole} onDone={(text) => { setMode(null); setNote(text ? { text } : null); setSnippets(readSnippets()); }} />}
    </div>
  );
}
