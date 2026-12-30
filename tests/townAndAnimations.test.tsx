// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { AnimationsPanel } from "../src/components/PbsEntityEditor/panels/AnimationsPanel";
import { TownMapPanel } from "../src/components/PbsEntityEditor/panels/TownMapPanel";
import { PbsEntityContext } from "../src/components/PbsEntityEditor/PbsEntityContext";
import { ProjectSaveProvider, useProjectSave } from "../src/context/ProjectSaveContext";

const files = vi.hoisted(() => ({ town: "", animations: null as { path: string; text: string }[] | null, written: [] as unknown[] }));
vi.mock("../src/services/tauriApi", () => ({
  listPbsFiles: async () => ["town_map.txt", "moves.txt"],
  readRawPbsFile: async (_: string, name: string) => name === "town_map.txt" ? files.town : "[EMBER]\nName = Ember\n[HOTFOOT]\nName = Hot Foot\n",
  writeRawPbsFile: async (_: string, name: string, text: string) => { files.written.push([name, text]); files.town = text; },
  loadSystemData: async () => ({ switches: ["", "Beat the Champion"] }),
  previewAudio: vi.fn(), stopAudio: async () => {}, isAudioPlaying: async () => false,
  invoke: async (name: string, args: Record<string, unknown>) => {
    if (name === "read_battle_animations") return files.animations;
    if (name === "write_battle_animation") files.written.push([args.path, args.text]);
    if (name === "read_project_graphic") throw new Error("none");
    return [];
  },
}));

const Save = () => { const { saveAll, dirtyCount } = useProjectSave(); return <button type="button" disabled={!dirtyCount} onClick={() => void saveAll("pbs-")}>Save all</button>; };
const show = (path: string, panel: React.ReactNode) => render(
  <ProjectSaveProvider>
    <PbsEntityContext.Provider value={{ pbsIndex: new Map([["moves.txt", ["EMBER", "HOTFOOT"]]]), projectPath: path, mapNames: new Map([[1, "Town"]]), onRename: () => {}, onNewPokemon: () => {}, onNewTrainer: () => {} }}>
      {panel}<Save />
    </PbsEntityContext.Provider>
  </ProjectSaveProvider>);

beforeEach(() => {
  files.written = [];
  HTMLCanvasElement.prototype.getContext = (() => null) as never;
});
afterEach(cleanup);

it("names a square of the town map without touching the rest of the file", async () => {
  files.animations = null;
  files.town = "# mine\n[0]\nName = Essen\nFilename = mapRegion0.png\nPoint = 1,0,Route 1,Cave\n";
  show("old", <TownMapPanel />);
  const map = await screen.findByRole("application");
  fireEvent.keyDown(map, { key: "ArrowRight" });
  expect((await screen.findByLabelText("Name") as HTMLInputElement).value).toBe("Route 1");
  fireEvent.keyDown(map, { key: "ArrowRight" });
  fireEvent.click(await screen.findByText("Name this square"));
  fireEvent.change(screen.getByLabelText("Name"), { target: { value: "Bluff" } });
  // Before v22 the game would not know these.
  expect(screen.queryByText("Picture of it")).toBeNull();
  fireEvent.change(screen.getByLabelText("Point of interest"), { target: { value: "Lighthouse" } });
  await waitFor(() => expect((screen.getByText("Save all") as HTMLButtonElement).disabled).toBe(false));
  fireEvent.click(screen.getByText("Save all"));
  await waitFor(() => expect(files.written).toEqual([["town_map.txt", "# mine\n[0]\nName = Essen\nFilename = mapRegion0.png\nPoint = 1,0,Route 1,Cave\nPoint = 2,0,Bluff,Lighthouse\n"]]));
});

it("copies an animation for another move, and says when there can be none", async () => {
  files.animations = [{ path: "Fire/Ember.txt", text: "[Move,EMBER]\nName = Ember\n<Spark>\n    Graphic = flame\n    Focus = Target\n    SetX = 0,0\n" }];
  show("new", <AnimationsPanel />);
  fireEvent.click(await screen.findByText("Copy for another move"));
  fireEvent.click(await screen.findByRole("button", { name: "HOTFOOT" }));
  await screen.findByRole("heading", { name: "Hot Foot · Fire" });
  await waitFor(() => expect((screen.getByText("Save all") as HTMLButtonElement).disabled).toBe(false));
  fireEvent.click(screen.getByText("Save all"));
  await waitFor(() => expect(files.written).toHaveLength(1));
  expect(files.written[0]).toEqual(["Fire/Hot Foot.txt", expect.stringContaining("[Move,HOTFOOT]\nName = Hot Foot\n<Spark>\n    Graphic = flame\n")]);
  cleanup();
  files.animations = null;
  show("older", <AnimationsPanel />);
  await screen.findByText(/this project is from before that/);
});
