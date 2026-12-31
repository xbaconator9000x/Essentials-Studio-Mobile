/**
 * The to-do list for a game. It is kept as Markdown that reads and edits fine
 * in Notepad too, so anything here that is not understood is kept as it was.
 */
import { invoke } from "./tauriApi";

export type Stage = "doing" | "todo" | "done";
export interface Task { key: number; text: string; stage: Stage; mapId?: number }
export interface TodoList { tasks: Task[]; /** Lines that are not tasks. */ notes: string[] }

export const STAGES: readonly { stage: Stage; title: string }[] = [
  { stage: "doing", title: "Doing now" }, { stage: "todo", title: "To do" }, { stage: "done", title: "Done" },
];

let lastKey = 0;
export const newTask = (text: string, stage: Stage = "todo", mapId?: number): Task => ({ key: ++lastKey, text: text.replace(/\s+/g, " ").trim(), stage, mapId });

export function parseTodo(text: string): TodoList {
  const list: TodoList = { tasks: [], notes: [] };
  let under: Stage = "todo";
  for (const line of text.replace(/^\ufeff/, "").split(/\r?\n/)) {
    const heading = /^##\s+(.+?)\s*$/.exec(line), stage = heading && STAGES.find(({ title }) => title.toLowerCase() === heading[1].toLowerCase())?.stage;
    if (stage) { under = stage; continue; }
    const task = /^\s*[-*]\s+\[([ xX])\]\s+(.+?)\s*$/.exec(line);
    if (task) {
      const map = /\s+\(map (\d+)\)$/.exec(task[2]);
      // The tick is what counts, wherever the line was put.
      const done = task[1] !== " ";
      list.tasks.push(newTask(map ? task[2].slice(0, map.index) : task[2], done ? "done" : under === "done" ? "todo" : under, map ? Number(map[1]) : undefined));
    } else if (line.trim() && line.trim() !== "# To-do list") list.notes.push(line);
  }
  return list;
}

export function writeTodo({ tasks, notes }: TodoList): string {
  const parts = STAGES.flatMap(({ stage, title }) => {
    const here = tasks.filter((task) => task.stage === stage);
    return here.length ? [`## ${title}\n\n${here.map(({ text, mapId }) => `- [${stage === "done" ? "x" : " "}] ${text}${mapId ? ` (map ${mapId})` : ""}`).join("\n")}`] : [];
  });
  return `${["# To-do list", ...(notes.length ? [notes.join("\n")] : []), ...parts].join("\n\n")}\n`;
}

export const loadTodo = async (projectPath: string): Promise<TodoList> => parseTodo(await invoke<string | null>("read_todo_list", { projectPath }) ?? "");
export const saveTodo = (projectPath: string, list: TodoList): Promise<void> => invoke("write_todo_list", { projectPath, text: writeTodo(list) });

/** Up past the one before it in the same part of the list, or down past the next. */
export function moveTask(tasks: readonly Task[], key: number, by: -1 | 1): Task[] {
  const at = tasks.findIndex((task) => task.key === key), next = [...tasks];
  if (at < 0) return next;
  for (let other = at + by; other >= 0 && other < tasks.length; other += by) {
    if (tasks[other].stage !== tasks[at].stage) continue;
    [next[at], next[other]] = [next[other], next[at]];
    break;
  }
  return next;
}
