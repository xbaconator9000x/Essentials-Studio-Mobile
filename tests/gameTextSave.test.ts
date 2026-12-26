import { beforeEach, describe, expect, it, vi } from "vitest";
import type { TextEntry } from "../src/services/gameText/texts";

const api = vi.hoisted(() => ({
  invoke: vi.fn(), loadDatabase: vi.fn(), loadMapEvents: vi.fn(), readRawPbsFile: vi.fn(), saveDatabase: vi.fn(), writeRawPbsFile: vi.fn(),
}));
const order = vi.hoisted(() => [] as string[]);
vi.mock("../src/services/tauriApi", () => api);
vi.mock("../src/services/savePoints", () => ({ keepSavePoint: vi.fn(async () => { order.push("save point"); }) }));
import { saveTexts } from "../src/services/gameText/save";
import { gatherTexts } from "../src/services/gameText/texts";

const say = (text: string) => ({ code: 101, indent: 0, parameters: [text] });
const event = (id: number, text: string) => ({ id, name: `E${id}`, x: 0, y: 0, pages: [{ list: [say(text), { code: 0, indent: 0, parameters: [] }] }] });
const pbs = { filename: "items.txt", text: "[POTION]\r\nName = Potion\r\nDescription = Heals.\r\n" };
const entries = () => gatherTexts({
  maps: [{ id: 1, name: "Town", events: [event(1, "Hello."), event(2, "Bye.")] }, { id: 2, name: "Cave", events: [event(1, "Dark.")] }],
  commonEvents: [{ id: 4, name: "PC", list: [say("Booting."), { code: 0, indent: 0, parameters: [] }] }],
} as never, [pbs]);
const edit = (all: TextEntry[], from: string, to: string) => ({ entry: all.find(({ text }) => text === from)!, to });

describe("saving game text", () => {
  beforeEach(() => {
    order.length = 0;
    vi.clearAllMocks();
    api.invoke.mockImplementation(async () => { order.push("map"); });
    api.loadMapEvents.mockImplementation(async (_: string, id: number) => ({ events: id === 1 ? [event(1, "Hello."), event(2, "Bye.")] : [event(1, "Changed meanwhile.")] }));
    api.loadDatabase.mockResolvedValue([null, { id: 4, name: "PC", list: [say("Booting."), { code: 0, indent: 0, parameters: [] }] }]);
    api.readRawPbsFile.mockResolvedValue(pbs.text);
  });

  it("makes a save point, then writes each map and file once", async () => {
    const all = entries();
    const wanted = [edit(all, "Hello.", "Hola."), edit(all, "Bye.", "Adiós."), edit(all, "Booting.", "Iniciando."), edit(all, "Heals.", "Cura, y mucho.")];
    const { saved, failed } = await saveTexts("/p", wanted);
    expect(failed).toEqual([]);
    expect(saved).toHaveLength(4);
    expect(order).toEqual(["save point", "map"]);
    const [command, args] = api.invoke.mock.calls[0];
    expect(command).toBe("save_events");
    expect(args.events.map((one: ReturnType<typeof event>) => one.pages[0].list[0].parameters[0])).toEqual(["Hola.", "Adiós."]);
    expect(api.saveDatabase.mock.calls[0][2][1].list[0].parameters[0]).toBe("Iniciando.");
    expect(api.writeRawPbsFile.mock.calls[0][2]).toContain("Cura, y mucho.");
  });

  it("saves the rest when one map has changed meanwhile, and says which", async () => {
    const all = entries();
    const { saved, failed } = await saveTexts("/p", [edit(all, "Dark.", "Oscuro."), edit(all, "Hello.", "Hola.")]);
    expect(saved).toEqual([all.find(({ text }) => text === "Hello.")!.id]);
    expect(failed).toEqual([{ where: "Cave", why: expect.stringContaining("changed since") }]);
  });
});
