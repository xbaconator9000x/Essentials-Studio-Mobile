// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { TilesetPalette } from "../src/components/TilesetPalette/TilesetPalette";

describe("mobile tileset palette", () => {
  afterEach(() => { cleanup(); vi.restoreAllMocks(); });

  it("rejects padded or outside edge tiles and accepts the last full tile", () => {
    const image = new Image();
    image.width = 256;
    image.height = 65;
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({ clearRect: vi.fn(),
      drawImage: vi.fn(), beginPath: vi.fn(), moveTo: vi.fn(), lineTo: vi.fn(), stroke: vi.fn(),
      strokeRect: vi.fn(), fillRect: vi.fn(),
    } as unknown as CanvasRenderingContext2D);
    const onSelectTile = vi.fn();
    const view = render(<TilesetPalette
      tilesetInfo={{ id: 1, name: "Test", tileset_name: "Test", autotile_names: [], passages: [], priorities: [], terrain_tags: [] }}
      tilesetImage={image} autotileImages={[]} selectedTileId={384} onSelectTile={onSelectTile} onClose={vi.fn()}
    />);
    const canvas = view.container.querySelector("canvas")!;
    vi.spyOn(canvas, "getBoundingClientRect").mockReturnValue({
      x: 0, y: 0, left: 0, top: 0, right: 256, bottom: 96, width: 256, height: 96, toJSON: () => ({}),
    });
    fireEvent.click(canvas, { clientX: 255, clientY: 63 });
    expect(onSelectTile).toHaveBeenCalledWith(399);
    fireEvent.click(canvas, { clientX: 255, clientY: 64 });
    fireEvent.click(canvas, { clientX: 256, clientY: 63 });
    fireEvent.click(canvas, { clientX: 1, clientY: -1 });
    expect(onSelectTile).toHaveBeenCalledTimes(1);
    fireEvent.keyDown(canvas, { key: "End" });
    expect(onSelectTile).toHaveBeenLastCalledWith(399);
  });

  it("makes named autotiles accessible buttons and prevents empty slots being selected", () => {
    const onSelectTile = vi.fn();
    render(<TilesetPalette
      tilesetInfo={{ id: 1, name: "Test", tileset_name: "Test", autotile_names: ["Water", ""], passages: [], priorities: [], terrain_tags: [] }}
      tilesetImage={null} autotileImages={[]} selectedTileId={384} onSelectTile={onSelectTile} onClose={vi.fn()}
    />);
    fireEvent.click(screen.getByRole("button", { name: "Auto" }));
    fireEvent.click(screen.getByRole("button", { name: "Autotile 1: Water" }));
    expect(onSelectTile).toHaveBeenCalledWith(48);
    expect((screen.getByRole("button", { name: "Autotile 2: empty" }) as HTMLButtonElement).disabled).toBe(true);
  });

  it("provides an accessible close control inside the palette", () => {
    const onClose = vi.fn();
    render(
      <TilesetPalette
        tilesetInfo={null}
        tilesetImage={null}
        autotileImages={[]}
        selectedTileId={384}
        onSelectTile={vi.fn()}
        onClose={onClose}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Close tileset palette" }));
    expect(onClose).toHaveBeenCalledOnce();
  });
});

describe("touch tile navigation", () => {
  afterEach(() => { cleanup(); vi.restoreAllMocks(); });

  it("jumps directly to a valid native tile ID and rejects padded rows", () => {
    const image = new Image();
    image.width = 256;
    image.height = 65; // two complete rows; third row is partial image padding
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({ clearRect: vi.fn(),
      drawImage: vi.fn(), beginPath: vi.fn(), moveTo: vi.fn(), lineTo: vi.fn(), stroke: vi.fn(),
      strokeRect: vi.fn(), fillRect: vi.fn(),
    } as unknown as CanvasRenderingContext2D);
    const onSelectTile = vi.fn();
    render(<TilesetPalette
      tilesetInfo={{ id: 1, name: "Test", tileset_name: "Test", autotile_names: [], passages: [], priorities: [], terrain_tags: [] }}
      tilesetImage={image} autotileImages={[]} selectedTileId={384} onSelectTile={onSelectTile} onClose={vi.fn()}
    />);
    fireEvent.click(screen.getByRole("button", { name: "Tile ID and arrow controls" }));
    const tileInput = screen.getByRole("spinbutton", { name: "Jump to tile ID" });
    fireEvent.change(tileInput, { target: { value: "399" } });
    fireEvent.click(screen.getByRole("button", { name: "Select tile ID" }));
    expect(onSelectTile).toHaveBeenCalledWith(399);

    fireEvent.change(tileInput, { target: { value: "400" } });
    expect((screen.getByRole("button", { name: "Select tile ID" }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.change(tileInput, { target: { value: "0" } });
    expect((screen.getByRole("button", { name: "Select tile ID" }) as HTMLButtonElement).disabled).toBe(true);
    expect(onSelectTile).toHaveBeenCalledTimes(1);
  });

  it("navigates exactly 8 tile IDs per row and clamps at real tileset edges", () => {
    const image = new Image();
    image.width = 256;
    image.height = 64;
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({ clearRect: vi.fn(),
      drawImage: vi.fn(), beginPath: vi.fn(), moveTo: vi.fn(), lineTo: vi.fn(), stroke: vi.fn(),
      strokeRect: vi.fn(), fillRect: vi.fn(),
    } as unknown as CanvasRenderingContext2D);
    const onSelectTile = vi.fn();
    const props = {
      tilesetInfo: { id: 1, name: "Test", tileset_name: "Test", autotile_names: [], passages: [], priorities: [], terrain_tags: [] },
      tilesetImage: image, autotileImages: [], onSelectTile, onClose: vi.fn(),
    };
    const view = render(<TilesetPalette {...props} selectedTileId={384} />);
    fireEvent.click(screen.getByRole("button", { name: "Tile ID and arrow controls" }));
    fireEvent.click(screen.getByRole("button", { name: "Tile right" }));
    expect(onSelectTile).toHaveBeenLastCalledWith(385);
    view.rerender(<TilesetPalette {...props} selectedTileId={385} />);
    fireEvent.click(screen.getByRole("button", { name: "Tile down" }));
    expect(onSelectTile).toHaveBeenLastCalledWith(393);
    view.rerender(<TilesetPalette {...props} selectedTileId={391} />);
    fireEvent.click(screen.getByRole("button", { name: "Tile right" }));
    expect(onSelectTile).toHaveBeenLastCalledWith(391);
    view.rerender(<TilesetPalette {...props} selectedTileId={399} />);
    fireEvent.click(screen.getByRole("button", { name: "Tile down" }));
    expect(onSelectTile).toHaveBeenLastCalledWith(399);
  });
});


describe("recent RMXP tile shortcuts", () => {
  afterEach(() => { cleanup(); vi.restoreAllMocks(); });

  it("retains ordered unique recent regular tiles and autotiles, and resets when the tileset changes", () => {
    const image = new Image();
    image.width = 256;
    image.height = 64;
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({ clearRect: vi.fn(),
      drawImage: vi.fn(), beginPath: vi.fn(), moveTo: vi.fn(), lineTo: vi.fn(), stroke: vi.fn(),
      strokeRect: vi.fn(), fillRect: vi.fn(),
    } as unknown as CanvasRenderingContext2D);
    const onSelectTile = vi.fn();
    const tileset = { id: 1, name: "Test", tileset_name: "Test", autotile_names: ["Water"], passages: [], priorities: [], terrain_tags: [] };
    const props = { tilesetInfo: tileset, tilesetImage: image, autotileImages: [], selectedTileId: 384, onSelectTile, onClose: vi.fn() };
    const view = render(<TilesetPalette {...props} />);
    fireEvent.click(screen.getByRole("button", { name: "Tile ID and arrow controls" }));
    fireEvent.click(screen.getByRole("button", { name: "Tile right" }));
    expect(screen.getByRole("button", { name: "Select recent tile 385" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Auto" }));
    fireEvent.click(screen.getByRole("button", { name: "Autotile 1: Water" }));
    fireEvent.click(screen.getByRole("button", { name: "Select recent tile 385" }));
    expect(onSelectTile).toHaveBeenLastCalledWith(385);
    expect(screen.getAllByRole("button", { name: "Select recent tile 385" })).toHaveLength(1);
    expect(screen.getByRole("button", { name: "Select recent tile 48" })).toBeTruthy();
    view.rerender(<TilesetPalette {...props} tilesetInfo={{ ...tileset, id: 2 }} />);
    expect(screen.queryByRole("button", { name: "Select recent tile 385" })).toBeNull();
  });
});


describe("tileset metadata refresh and RMXP tile-ID limits", () => {
  afterEach(() => { cleanup(); vi.restoreAllMocks(); });

  it("preserves recent shortcuts when the same tileset metadata is reconstructed", () => {
    const image = new Image();
    image.width = 256;
    image.height = 64;
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({ clearRect: vi.fn(),
      drawImage: vi.fn(), beginPath: vi.fn(), moveTo: vi.fn(), lineTo: vi.fn(), stroke: vi.fn(),
      strokeRect: vi.fn(), fillRect: vi.fn(),
    } as unknown as CanvasRenderingContext2D);
    const tileset = { id: 7, name: "Forest", tileset_name: "Forest", autotile_names: [], passages: [], priorities: [], terrain_tags: [] };
    const props = { tilesetImage: image, autotileImages: [], selectedTileId: 384, onSelectTile: vi.fn(), onClose: vi.fn() };
    const view = render(<TilesetPalette {...props} tilesetInfo={tileset} />);
    fireEvent.click(screen.getByRole("button", { name: "Tile ID and arrow controls" }));
    fireEvent.click(screen.getByRole("button", { name: "Tile right" }));
    expect(screen.getByRole("button", { name: "Select recent tile 385" })).toBeTruthy();
    view.rerender(<TilesetPalette {...props} tilesetInfo={{ ...tileset, name: "Forest Updated" }} />);
    expect(screen.getByRole("button", { name: "Select recent tile 385" })).toBeTruthy();
    view.rerender(<TilesetPalette {...props} tilesetInfo={{ ...tileset, id: 8 }} />);
    expect(screen.queryByRole("button", { name: "Select recent tile 385" })).toBeNull();
  });

  it("clamps End and down navigation to the final representable RMXP row", () => {
    const image = new Image();
    image.width = 256;
    image.height = 140000;
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({ clearRect: vi.fn(),
      drawImage: vi.fn(), beginPath: vi.fn(), moveTo: vi.fn(), lineTo: vi.fn(), stroke: vi.fn(),
      strokeRect: vi.fn(), fillRect: vi.fn(),
    } as unknown as CanvasRenderingContext2D);
    const onSelectTile = vi.fn();
    const view = render(<TilesetPalette
      tilesetInfo={{ id: 1, name: "Tall", tileset_name: "Tall", autotile_names: [], passages: [], priorities: [], terrain_tags: [] }}
      tilesetImage={image} autotileImages={[]} selectedTileId={384}
      onSelectTile={onSelectTile} onClose={vi.fn()}
    />);
    const canvas = view.container.querySelector("canvas")!;
    fireEvent.keyDown(canvas, { key: "End" });
    expect(onSelectTile).toHaveBeenLastCalledWith(32767);
    view.rerender(<TilesetPalette
      tilesetInfo={{ id: 1, name: "Tall", tileset_name: "Tall", autotile_names: [], passages: [], priorities: [], terrain_tags: [] }}
      tilesetImage={image} autotileImages={[]} selectedTileId={32767}
      onSelectTile={onSelectTile} onClose={vi.fn()}
    />);
    fireEvent.keyDown(canvas, { key: "ArrowDown" });
    expect(onSelectTile).toHaveBeenLastCalledWith(32767);
  });

  it("does not select out-of-range RMXP tile IDs with End or arrow keys", () => {
    const image = new Image();
    image.width = 256;
    image.height = 140000;
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({ clearRect: vi.fn(),
      drawImage: vi.fn(), beginPath: vi.fn(), moveTo: vi.fn(), lineTo: vi.fn(), stroke: vi.fn(),
      strokeRect: vi.fn(), fillRect: vi.fn(),
    } as unknown as CanvasRenderingContext2D);
    const onSelectTile = vi.fn();
    const view = render(<TilesetPalette
      tilesetInfo={{ id: 1, name: "Tall", tileset_name: "Tall", autotile_names: [], passages: [], priorities: [], terrain_tags: [] }}
      tilesetImage={image} autotileImages={[]} selectedTileId={32767} onSelectTile={onSelectTile} onClose={vi.fn()}
    />);
    const canvas = view.container.querySelector("canvas")!;
    fireEvent.keyDown(canvas, { key: "ArrowDown" });
    fireEvent.keyDown(canvas, { key: "End" });
    // Navigation clamps to the last valid RMXP tile rather than emitting an invalid ID.
    expect(onSelectTile).toHaveBeenCalledTimes(2);
    expect(onSelectTile).toHaveBeenNthCalledWith(1, 32767);
    expect(onSelectTile).toHaveBeenNthCalledWith(2, 32767);
  });
});

describe("scroll-safe tileset touch and return to painting", () => {
  afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });
  it("ignores synthetic clicks after dragging and cancellation, but accepts next tap", () => {
    // JSDOM lacks PointerEvent; its fallback Event drops clientX/clientY.
    // Browser pointer events carry MouseEvent coordinates, so model those
    // faithfully instead of turning a swipe into (undefined, undefined).
    vi.stubGlobal("PointerEvent", MouseEvent);
    const image = new Image(); image.width = 256; image.height = 96;
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({ clearRect: vi.fn(),
      drawImage: vi.fn(), beginPath: vi.fn(), moveTo: vi.fn(), lineTo: vi.fn(),
      stroke: vi.fn(), strokeRect: vi.fn(), fillRect: vi.fn(),
    } as unknown as CanvasRenderingContext2D);
    const select = vi.fn();
    const view = render(<TilesetPalette
      tilesetInfo={{ id: 1, name: "Forest", tileset_name: "Forest", autotile_names: [], passages: [], priorities: [], terrain_tags: [] }}
      tilesetImage={image} autotileImages={[]} selectedTileId={384} onSelectTile={select} onClose={vi.fn()} />);
    const canvas = view.container.querySelector("canvas")!;
    vi.spyOn(canvas, "getBoundingClientRect").mockReturnValue({
      x: 0, y: 0, left: 0, top: 0, right: 256, bottom: 96, width: 256, height: 96, toJSON: () => ({}),
    });
    fireEvent.pointerDown(canvas, { clientX: 10, clientY: 10 });
    fireEvent.pointerMove(canvas, { clientX: 10, clientY: 45 });
    fireEvent.pointerUp(canvas);
    fireEvent.click(canvas, { clientX: 10, clientY: 45, detail: 1 });
    expect(select).not.toHaveBeenCalled();
    fireEvent.pointerDown(canvas, { clientX: 33, clientY: 10 });
    fireEvent.pointerUp(canvas);
    fireEvent.click(canvas, { clientX: 33, clientY: 10, detail: 1 });
    expect(select).toHaveBeenCalledWith(385);
    expect(select).toHaveBeenCalledTimes(1);
    fireEvent.pointerDown(canvas, { clientX: 40, clientY: 40 });
    fireEvent.pointerCancel(canvas);
    fireEvent.click(canvas, { clientX: 40, clientY: 40, detail: 1 });
    expect(select).toHaveBeenCalledTimes(1);
  });
  it("returns to map with selected autotile unchanged", () => {
    const select = vi.fn(), close = vi.fn();
    render(<TilesetPalette
      tilesetInfo={{ id: 1, name: "Forest", tileset_name: "Forest", autotile_names: ["Water"], passages: [], priorities: [], terrain_tags: [] }}
      tilesetImage={null} autotileImages={[]} selectedTileId={384} onSelectTile={select} onClose={close} />);
    fireEvent.click(screen.getByRole("button", { name: "Auto" }));
    fireEvent.click(screen.getByRole("button", { name: "Autotile 1: Water" }));
    fireEvent.click(screen.getByRole("button", { name: "Close tileset palette" }));
    expect(select).toHaveBeenCalledExactlyOnceWith(48);
    expect(close).toHaveBeenCalledOnce();
  });
});

describe("magnified mobile tile selection", () => {
  afterEach(() => { cleanup(); vi.restoreAllMocks(); });

  it("scales hit testing and keeps the same native RMXP tile ID", () => {
    const image = new Image();
    image.width = 256;
    image.height = 64;
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({ clearRect: vi.fn(),
      drawImage: vi.fn(), beginPath: vi.fn(), moveTo: vi.fn(), lineTo: vi.fn(), stroke: vi.fn(),
      strokeRect: vi.fn(), fillRect: vi.fn(),
    } as unknown as CanvasRenderingContext2D);
    const onSelectTile = vi.fn();
    const view = render(<TilesetPalette
      tilesetInfo={{ id: 1, name: "Forest", tileset_name: "Forest", autotile_names: [], passages: [], priorities: [], terrain_tags: [] }}
      tilesetImage={image} autotileImages={[]} selectedTileId={384}
      onSelectTile={onSelectTile} onClose={vi.fn()}
    />);
    const canvas = view.container.querySelector("canvas")!;
    fireEvent.click(screen.getByRole("button", { name: "2× tile size" }));
    expect(canvas.style.width).toBe("512px");
    expect(screen.getByRole("button", { name: "2× tile size" }).getAttribute("aria-pressed")).toBe("true");
    vi.spyOn(canvas, "getBoundingClientRect").mockReturnValue({
      x: 0, y: 0, left: 0, top: 0, right: 512, bottom: 128,
      width: 512, height: 128, toJSON: () => ({}),
    });
    fireEvent.click(canvas, { clientX: 95, clientY: 80 });
    expect(onSelectTile).toHaveBeenCalledWith(393);
    fireEvent.click(screen.getByRole("button", { name: "1× tile size" }));
    expect(canvas.style.width).toBe("256px");
  });
});


describe("compact portrait tile controls", () => {
  afterEach(() => { cleanup(); vi.restoreAllMocks(); });
  it("collapses advanced tile navigation without changing native tile selection", () => {
    const image = new Image(); image.width = 256; image.height = 64;
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({ clearRect: vi.fn(), drawImage: vi.fn(), beginPath: vi.fn(), moveTo: vi.fn(), lineTo: vi.fn(), stroke: vi.fn(), strokeRect: vi.fn(), fillRect: vi.fn() } as unknown as CanvasRenderingContext2D);
    const select = vi.fn();
    render(<TilesetPalette tilesetInfo={{ id: 1, name: "Forest", tileset_name: "Forest", autotile_names: [], passages: [], priorities: [], terrain_tags: [] }} tilesetImage={image} autotileImages={[]} selectedTileId={384} onSelectTile={select} onClose={vi.fn()} />);
    const toggle = screen.getByRole("button", { name: "Tile ID and arrow controls" });
    expect(toggle.getAttribute("aria-expanded")).toBe("false");
    expect(screen.queryByRole("spinbutton", { name: "Jump to tile ID" })).toBeNull();
    fireEvent.click(toggle);
    expect(toggle.getAttribute("aria-expanded")).toBe("true");
    fireEvent.click(screen.getByRole("button", { name: "Tile right" }));
    expect(select).toHaveBeenCalledWith(385);
    fireEvent.click(toggle);
    expect(screen.queryByRole("spinbutton", { name: "Jump to tile ID" })).toBeNull();
  });
});
