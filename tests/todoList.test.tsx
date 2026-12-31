// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { TodoList } from "../src/components/TodoList/TodoList";
import { deviceName, reportUrl } from "../src/services/report";
import { moveTask, parseTodo, writeTodo } from "../src/services/todoList";

const disk = vi.hoisted(() => ({ text: null as string | null }));
vi.mock("../src/services/tauriApi", () => ({ invoke: async (name: string, args: { text?: string }) => {
  if (name === "read_todo_list") return disk.text;
  if (name === "write_todo_list") disk.text = args.text!;
  return null;
} }));
afterEach(cleanup);

const TEXT = `# To-do list

Ask Sam about music

## Doing now

- [ ] Gym 1 puzzle (map 12)

## To do

- [ ] Rival's second team
- [ ] Shop prices

## Done

- [x] Title screen
`;

it("reads and writes the same list, with anybody's own notes", () => {
  expect(writeTodo(parseTodo(TEXT))).toBe(TEXT);
  expect(parseTodo("* [X] one\r\n- [ ] two (map 3)\r\n").tasks).toMatchObject([{ text: "one", stage: "done" }, { text: "two", stage: "todo", mapId: 3 }]);
  const { tasks } = parseTodo(TEXT);
  expect(moveTask(tasks, tasks[2].key, -1).map(({ text }) => text)).toEqual(["Gym 1 puzzle", "Shop prices", "Rival's second team", "Title screen"]);
  expect(moveTask(tasks, tasks[0].key, -1)).toEqual(tasks);
});

it("adds, finishes and deletes tasks, saving each time", async () => {
  disk.text = null;
  const onOpenMap = vi.fn();
  render(<TodoList projectPath="p" mapInfos={{ 12: { name: "Cedolan Gym" } }} onOpenMap={onOpenMap} onClose={() => {}} />);
  const box = await screen.findByLabelText("New task");
  for (const text of ["Gym 1 (map 12)", "Shop prices"]) {
    fireEvent.change(box, { target: { value: text.replace(" (map 12)", "") } });
    fireEvent.click(screen.getByText("Add"));
  }
  fireEvent.click(screen.getByLabelText("Done: Shop prices"));
  expect(screen.getByText("1 of 2 done")).toBeTruthy();
  fireEvent.click(screen.getByText("Gym 1"));
  fireEvent.click(await screen.findByText("Link to a map"));
  fireEvent.click(await screen.findByText(/Cedolan Gym/));
  fireEvent.click(screen.getByRole("button", { name: "Doing now" }));
  await waitFor(() => expect(disk.text).toBe("# To-do list\n\n## Doing now\n\n- [ ] Gym 1 (map 12)\n\n## Done\n\n- [x] Shop prices\n"));
  fireEvent.click(screen.getByText("Cedolan Gym", { selector: ".todo-list-map" }));
  expect(onOpenMap).toHaveBeenCalledWith(12);
  fireEvent.click(screen.getByText("Delete"));
  await waitFor(() => expect(disk.text).toBe("# To-do list\n\n## Done\n\n- [x] Shop prices\n"));
});

it("fills in the report form", () => {
  const pixel = "Mozilla/5.0 (Linux; Android 16; Pixel 8 Build/BP1A) AppleWebKit/537.36 Chrome/140.0.0.0 Mobile Safari/537.36";
  expect(deviceName(pixel)).toBe("Android 16 (Pixel 8), Chrome 140");
  expect(deviceName("Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605 Version/18.0 Mobile/15E148 Safari/604.1")).toBe("iPhone, Safari");
  const url = new URL(reportUrl("bug", pixel));
  expect(Object.fromEntries(url.searchParams)).toMatchObject({ template: "bug.yml", device: "Android 16 (Pixel 8), Chrome 140" });
  expect(url.href).toMatch(/^https:\/\/github\.com\/xbaconator9000x\/Essentials-Studio-Mobile\/issues\/new\?[\w=&%+.*-]+$/);
});
