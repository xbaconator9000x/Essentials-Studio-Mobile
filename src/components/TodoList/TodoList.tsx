import { useEffect, useRef, useState, type FormEvent } from "react";
import { useBackToClose } from "../../hooks/useBackToClose";
import { loadTodo, moveTask, newTask, saveTodo, STAGES, type Stage, type Task, type TodoList as List } from "../../services/todoList";
import type { MapInfo } from "../../types";
import { BottomSheet } from "../shared/BottomSheet";
import { SearchSheet } from "../shared/SearchSheet";
import "./TodoList.css";

interface Props {
  projectPath: string;
  mapInfos: Record<number, Pick<MapInfo, "name">>;
  onOpenMap: (mapId: number) => void;
  onClose: () => void;
}

/** What is left to make in the game. Every change is saved as it is made. */
export function TodoList({ projectPath, mapInfos, onOpenMap, onClose }: Props) {
  const [list, setList] = useState<List | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [editing, setEditing] = useState<number | null>(null);
  const [showDone, setShowDone] = useState(false);
  const saving = useRef<Promise<void>>(Promise.resolve());
  useBackToClose(onClose, editing === null);
  useEffect(() => {
    let current = true;
    loadTodo(projectPath).then((loaded) => { if (current) setList(loaded); }, (cause) => { if (current) setError(`Could not read the list: ${String(cause)}`); });
    return () => { current = false; };
  }, [projectPath]);

  const setTasks = (tasks: Task[]) => {
    const next = { ...list!, tasks };
    setList(next);
    // One after another, so the last change is the one that stays.
    saving.current = saving.current.then(() => saveTodo(projectPath, next)).then(() => setError(null), (cause) => setError(`Not saved: ${String(cause)}`));
  };
  const change = (key: number, patch: Partial<Task>) => setTasks(list!.tasks.map((task) => task.key === key ? { ...task, ...patch } : task));
  const add = (event: FormEvent) => {
    event.preventDefault();
    if (!list || !draft.trim()) return;
    setTasks([...list.tasks, newTask(draft)]);
    setDraft("");
  };
  const tasks = list?.tasks ?? [], done = tasks.filter(({ stage }) => stage === "done").length;
  const edited = tasks.find(({ key }) => key === editing);
  return (
    <div className="todo-list" role="dialog" aria-modal="true" aria-label="To-do list">
      <header>
        <h2>To-do list</h2>
        <button type="button" aria-label="Close" onClick={onClose}>×</button>
      </header>
      {error && <p className="todo-list-error" role="alert">{error}</p>}
      {list && (
        <div className="todo-list-body">
          {tasks.length > 0 && (
            <div className="todo-list-progress">
              <progress max={tasks.length} value={done} aria-label="Done so far" />
              <span>{done} of {tasks.length} done</span>
            </div>
          )}
          <form onSubmit={add}>
            <input value={draft} aria-label="New task" placeholder="Something to make or fix" enterKeyHint="done" onChange={(event) => setDraft(event.target.value)} />
            <button type="submit" disabled={!draft.trim()}>Add</button>
          </form>
          {!tasks.length && <p className="todo-list-empty">Write down what your game still needs. The list is kept in your project, so it comes along when you export it.</p>}
          {STAGES.map(({ stage, title }) => {
            const here = tasks.filter((task) => task.stage === stage), folded = stage === "done" && !showDone;
            return here.length > 0 && (
              <section key={stage} aria-label={title}>
                {stage === "done"
                  ? <button type="button" className="todo-list-fold" aria-expanded={showDone} onClick={() => setShowDone(!showDone)}>{title} ({here.length})</button>
                  : <h3>{title}</h3>}
                {!folded && (
                  <ul>
                    {here.map((task) => (
                      <li key={task.key} className={stage === "done" ? "is-done" : undefined}>
                        <label><input type="checkbox" checked={stage === "done"} aria-label={`Done: ${task.text}`} onChange={(event) => change(task.key, { stage: event.target.checked ? "done" : "todo" })} /></label>
                        <button type="button" className="todo-list-text" onClick={() => setEditing(task.key)}>{task.text}</button>
                        {task.mapId !== undefined && mapInfos[task.mapId] && <button type="button" className="todo-list-map" onClick={() => onOpenMap(task.mapId!)}>{mapInfos[task.mapId].name}</button>}
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            );
          })}
        </div>
      )}
      {edited && (
        <TaskSheet key={edited.key} task={edited} mapInfos={mapInfos} onChange={(patch) => change(edited.key, patch)} onMove={(by) => setTasks(moveTask(tasks, edited.key, by))}
          onDelete={() => { setTasks(tasks.filter(({ key }) => key !== edited.key)); setEditing(null); }} onClose={() => setEditing(null)} />
      )}
    </div>
  );
}

function TaskSheet({ task, mapInfos, onChange, onMove, onDelete, onClose }: {
  task: Task; mapInfos: Props["mapInfos"]; onChange: (patch: Partial<Task>) => void; onMove: (by: -1 | 1) => void; onDelete: () => void; onClose: () => void;
}) {
  const [text, setText] = useState(task.text), [picking, setPicking] = useState(false);
  const keep = () => { const plain = text.replace(/\s+/g, " ").trim(); if (plain && plain !== task.text) onChange({ text: plain }); };
  const maps = Object.entries(mapInfos).map(([id, { name }]) => ({ id: Number(id), name })).sort((a, b) => a.id - b.id);
  return (
    <BottomSheet title="Task" onClose={() => { keep(); onClose(); }}>
      <div className="todo-list-sheet">
        <textarea rows={2} aria-label="Task" value={text} onChange={(event) => setText(event.target.value)} onBlur={keep} />
        <div role="group" aria-label="How far along">
          {STAGES.map(({ stage, title }: { stage: Stage; title: string }) => <button key={stage} type="button" aria-pressed={task.stage === stage} onClick={() => onChange({ stage })}>{title}</button>)}
        </div>
        <div>
          <button type="button" onClick={() => setPicking(true)}>{task.mapId === undefined ? "Link to a map" : `Map: ${mapInfos[task.mapId]?.name ?? `${task.mapId}, which is gone`}`}</button>
          {task.mapId !== undefined && <button type="button" onClick={() => onChange({ mapId: undefined })}>Unlink</button>}
        </div>
        <div>
          <button type="button" onClick={() => onMove(-1)}>Move up</button>
          <button type="button" onClick={() => onMove(1)}>Move down</button>
          <button type="button" className="is-danger" onClick={onDelete}>Delete</button>
        </div>
      </div>
      {picking && <SearchSheet title="Which map?" items={maps} value={task.mapId ?? 0} digits={3} onClose={() => setPicking(false)} onPick={(mapId) => { onChange({ mapId }); setPicking(false); }} />}
    </BottomSheet>
  );
}
