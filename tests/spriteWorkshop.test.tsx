// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { blank, type Pixels } from "../src/services/pokemonArt";
import { colourAt, put } from "../src/services/workshop/pixels";
import type { Opened } from "../src/services/workshop/files";
import type { Picture } from "../src/services/workshop/picture";

const files = vi.hoisted(() => ({ openPicture: vi.fn(), savePicture: vi.fn(), nearestShiny: vi.fn(), readFrom: vi.fn() }));
vi.mock("../src/services/workshop/files", () => files);
vi.mock("../src/services/assets", async (real) => ({ ...await real<object>(), listAssets: vi.fn(async () => [{ path: "Graphics/Pokemon/Front/EEVEE.png", size: 1 }, { path: "Graphics/Characters/boy.png", size: 1 }]) }));
vi.mock("../src/services/projectGraphics", () => ({ loadGraphic: vi.fn(async () => "data:,"), clearGraphics: vi.fn() }));
import { SpriteWorkshop } from "../src/components/SpriteWorkshop/SpriteWorkshop";
import { flat, newPicture } from "../src/services/workshop/picture";

/** jsdom has no pointers. */
class Pointer extends MouseEvent {
  pointerId: number; pointerType: string;
  constructor(type: string, init: PointerEventInit = {}) { super(type, init); this.pointerId = init.pointerId ?? 1; this.pointerType = init.pointerType ?? "mouse"; }
}
vi.stubGlobal("PointerEvent", Pointer);
vi.stubGlobal("ImageData", class { });

const RED = 0xc82828;
const opened = (image: Pixels, more: Partial<Opened> = {}): Opened => ({ picture: newPicture(image), scale: 2, limit: null, dirty: false, base: "x", oddShiny: 0, ...more });
const saved = () => files.savePicture.mock.calls.at(-1)![2] as Picture;

beforeEach(() => {
  localStorage.clear();
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
  // The drawing is laid out at one screen pixel to each of its own.
  vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(32 + 24);
  vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(32 + 80);
  files.savePicture.mockResolvedValue("y");
  files.nearestShiny.mockResolvedValue(new Map());
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

async function openEevee(props: Partial<Opened> = {}) {
  const image = blank(32, 32);
  for (let x = 4; x < 12; x++) put(image, x, 20, RED);
  files.openPicture.mockResolvedValue(opened(image, props));
  const onClose = vi.fn(), onSaved = vi.fn();
  render(<SpriteWorkshop projectPath="/p" start="Pokemon/Front/EEVEE.png" onClose={onClose} onSaved={onSaved} />);
  const canvas = await screen.findByRole("application", { name: "Drawing" });
  /** The paper starts 12 from the left and 68 from the top. */
  const at = (x: number, y: number) => ({ clientX: 12 + x, clientY: 68 + y });
  const drag = (from: [number, number], to: [number, number], id = 1) => {
    fireEvent.pointerDown(canvas, { pointerId: id, ...at(...from) });
    fireEvent.pointerMove(canvas, { pointerId: id, ...at(...to) });
    fireEvent.pointerUp(canvas, { pointerId: id, ...at(...to) });
  };
  return { canvas, at, drag, onClose, onSaved };
}
const press = (name: string | RegExp) => fireEvent.click(screen.getByRole("button", { name }));

describe("the sprite workshop", () => {
  it("draws, goes back and forward, and saves", async () => {
    const { drag, onSaved } = await openEevee();
    expect((screen.getByRole("button", { name: "Save" }) as HTMLButtonElement).disabled).toBe(true);
    drag([2, 2], [6, 2]);
    press("Undo");
    press("Redo");
    press("Save");
    await screen.findByText("Saved into the game.");
    const image = flat(saved());
    expect([2, 3, 4, 5, 6].map((x) => colourAt(image, x, 2))).toEqual(Array(5).fill(RED));
    expect(colourAt(image, 7, 2)).toBeNull();
    expect(onSaved).toHaveBeenCalled();
  });

  it("takes back a stroke when a second finger comes down to move the paper", async () => {
    const { canvas, at } = await openEevee();
    fireEvent.pointerDown(canvas, { pointerId: 1, pointerType: "touch", ...at(2, 2) });
    fireEvent.pointerDown(canvas, { pointerId: 2, pointerType: "touch", ...at(20, 20) });
    fireEvent.pointerUp(canvas, { pointerId: 1, ...at(2, 2) });
    fireEvent.pointerUp(canvas, { pointerId: 2, ...at(20, 20) });
    expect((screen.getByRole("button", { name: "Undo" }) as HTMLButtonElement).disabled).toBe(true);
  });

  it("moves the paper with one finger without drawing, until a tool or colour is chosen", async () => {
    const { drag } = await openEevee();
    const undo = () => screen.getByRole("button", { name: "Undo" }) as HTMLButtonElement;
    const move = () => screen.getByRole("button", { name: "Move" }).getAttribute("aria-pressed");
    press("Move");
    drag([2, 2], [6, 2]);
    expect(undo().disabled).toBe(true);
    press("Pencil");
    expect(move()).toBe("false");
    press("Move");
    press(/^Draw with/);
    expect(move()).toBe("false");
    drag([2, 2], [6, 2]);
    expect(undo().disabled).toBe(false);
  });

  it("picks a colour up with one tap, then goes back to the tool", async () => {
    const { canvas, at, drag } = await openEevee();
    press("Fill");
    press("Pick");
    fireEvent.pointerDown(canvas, { pointerId: 1, ...at(5, 20) });
    fireEvent.pointerUp(canvas, { pointerId: 1, ...at(5, 20) });
    screen.getByText("Picked up #c82828.", { exact: false });
    expect(screen.getByRole("button", { name: "Pick" }).getAttribute("aria-pressed")).toBe("false");
    expect(screen.getByRole("button", { name: "Fill" }).getAttribute("aria-pressed")).toBe("true");
    expect((screen.getByRole("button", { name: "Undo" }) as HTMLButtonElement).disabled).toBe(true);
    drag([2, 2], [2, 2]);
    expect((screen.getByRole("button", { name: "Undo" }) as HTMLButtonElement).disabled).toBe(false);
  });

  it("steps through a walking sprite, and picks one from all of them", async () => {
    files.openPicture.mockResolvedValue(opened(blank(64, 96)));
    render(<SpriteWorkshop projectPath="/p" start="Characters/NPC.png" onClose={vi.fn()} onSaved={vi.fn()} />);
    await screen.findByRole("application", { name: "Drawing" });
    press("Next step");
    press("Choose a step, now Down 1");
    fireEvent.click(within(screen.getByRole("dialog", { name: "Choose a step" })).getByRole("button", { name: "Up 4" }));
    expect(screen.queryByRole("dialog", { name: "Choose a step" })).toBeNull();
    press("Choose a step, now Up 4");
    press("Work on all of them");
    press("Step before");
    press("Next step");
    screen.getByRole("button", { name: "Choose a step, now Down 1" });
  });

  it("moves what is selected and leaves nothing behind", async () => {
    const { drag } = await openEevee();
    press("Select");
    drag([4, 18], [11, 22]);
    drag([6, 20], [6, 10]);
    press("Done");
    press("Save");
    await screen.findByText("Saved into the game.");
    expect(colourAt(flat(saved()), 4, 10)).toBe(RED);
    expect(colourAt(flat(saved()), 4, 20)).toBeNull();
  });

  it("draws on a layer without touching the one below", async () => {
    const { drag } = await openEevee();
    press("Layers");
    fireEvent.click(within(screen.getByRole("dialog", { name: "Layers" })).getByRole("button", { name: "New layer" }));
    press("Close layers");
    press("Eraser");
    drag([4, 20], [11, 20]);
    press("Save");
    await screen.findByText("Saved into the game.");
    expect(saved().layers).toHaveLength(2);
    expect(colourAt(flat(saved()), 5, 20)).toBe(RED);
  });

  it("leaves a shiny that is drawn separately alone until asked", async () => {
    await openEevee({ oddShiny: 7 });
    press("Shiny");
    screen.getByText(/7 pixels differ/);
    press("Leave it separate");
    expect(files.nearestShiny).not.toHaveBeenCalled();
    press("Shiny");
    press("Join them");
    await screen.findByRole("dialog", { name: "Shiny colours" });
    fireEvent.click(screen.getByRole("button", { name: "#c82828 becomes #c82828" }));
    fireEvent.change(screen.getByRole("textbox", { name: "Code" }), { target: { value: "#28c828" } });
    press("Close shiny colours");
    press("Save");
    await screen.findByText("Saved into the game, with its shiny.");
    expect(saved().shiny).toEqual(new Map([[RED, 0x28c828]]));
  });

  it("changes a colour everywhere, and its shiny goes along", async () => {
    const image = blank(32, 32);
    put(image, 5, 5, RED);
    await openEevee({ picture: { ...newPicture(image), shiny: new Map([[RED, 0x111111]]) } });
    press(/^Colours, now/);
    fireEvent.change(screen.getByRole("textbox", { name: "Code" }), { target: { value: "#0000ff" } });
    press(/^Change/);
    press("Close colours");
    press("Save");
    await screen.findByText(/^Saved into the game/);
    expect(colourAt(flat(saved()), 5, 5)).toBe(0x0000ff);
    expect(saved().shiny).toEqual(new Map([[0x0000ff, 0x111111]]));
  });

  it("asks before leaving, and a failed save keeps the drawing open", async () => {
    const { drag, onClose } = await openEevee();
    files.savePicture.mockRejectedValueOnce(new Error("No room"));
    drag([1, 1], [2, 1]);
    press("Leave this picture");
    press("Save into the game");
    await screen.findByText(/No room/);
    expect(onClose).not.toHaveBeenCalled();
    press("Leave this picture");
    press("Finish it later");
    await waitFor(() => expect(onClose).toHaveBeenCalled());
  });

  it("opens the one there is instead of starting over it", async () => {
    files.openPicture.mockResolvedValue(opened(blank(32, 32)));
    render(<SpriteWorkshop projectPath="/p" onClose={() => {}} onSaved={() => {}} />);
    await screen.findByRole("button", { name: /^Characters/ });
    press("New");
    fireEvent.change(screen.getByRole("textbox", { name: "Name" }), { target: { value: "eevee" } });
    press(/is in the game already/);
    await screen.findByRole("application", { name: "Drawing" });
    expect(files.openPicture).toHaveBeenCalledWith("/p", "Pokemon/Front/EEVEE.png");
  });

  it("hands a drawing to the screen that asked for it", async () => {
    const onUse = vi.fn();
    render(<SpriteWorkshop projectPath="/p" start="Pokemon/Front/NEW.png" taking={{ image: null, onUse }} onClose={() => {}} onSaved={() => {}} />);
    await screen.findByRole("application", { name: "Drawing" });
    press("Use it");
    const [image, shiny] = onUse.mock.calls[0];
    expect([image.width, shiny]).toEqual([192, null]);
    expect(files.savePicture).not.toHaveBeenCalled();
  });
});
