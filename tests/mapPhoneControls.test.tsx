// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { MapPhoneControls } from "../src/components/MapEditor/MapPhoneControls";
import type { MapToolbarProps } from "../src/components/MapEditor/MapToolbar";
import { mapControlProps, selection } from "./mapControlsProps";

afterEach(() => { cleanup(); document.body.innerHTML = ""; });

function setup(overrides: Partial<MapToolbarProps> = {}, message: string | null = null) {
  const dockHost = document.body.appendChild(document.createElement("div"));
  const props = {
    ...mapControlProps(overrides), dockHost, message, selectedTileId: 384, tilesetImage: null, autotileImages: [],
    onStartEditing: vi.fn(), onSelectAll: vi.fn(), onDeselect: vi.fn(),
  };
  render(<MapPhoneControls {...props} />);
  return props;
}
const button = (name: string) => screen.getByRole("button", { name }) as HTMLButtonElement;

describe("map controls on phones", () => {
  it("offers one clear way into editing while the map is view only", () => {
    const props = setup({ readOnly: true });
    expect(screen.queryByRole("group", { name: "Paint dock" })).toBeNull();
    fireEvent.click(button("Edit map"));
    expect(props.onStartEditing).toHaveBeenCalledOnce();
  });

  it("switches layers, showing a hidden one before painting on it", () => {
    const props = setup({ showLayers: [true, false, true] });
    expect(button("Layer 1").getAttribute("aria-pressed")).toBe("true");
    fireEvent.click(button("Layer 2"));
    expect(props.onToggleLayerVisibility).toHaveBeenCalledWith(1, true);
    expect(props.setSelectedLayer).toHaveBeenCalledWith(1);
    fireEvent.click(button("Events layer"));
    expect(props.setSelectedLayer).toHaveBeenLastCalledWith(3);
    expect(props.onToggleLayerVisibility).toHaveBeenCalledOnce();
  });

  it("does not offer painting while every layer is selected, but still allows selecting", () => {
    setup({ selectedLayer: -1 });
    expect(screen.getByRole("status").textContent).toContain("Pick layer 1, 2 or 3");
    expect(button("Use pen map tool").disabled).toBe(true);
    fireEvent.click(button("Show more paint tools"));
    expect(button("Use rect map tool").disabled).toBe(true);
    expect(button("Use select map tool").disabled).toBe(false);
  });

  it("swaps the paint tools for event tools on the events layer", () => {
    const props = setup({ selectedLayer: 3, hasClipboardEvent: false });
    expect(screen.queryByRole("button", { name: "Use pen map tool" })).toBeNull();
    expect(button("Place copied map event").disabled).toBe(true);
    fireEvent.click(button("Place new map event"));
    expect(props.onToggleEventPlacement).toHaveBeenCalledWith("create");
    fireEvent.click(button("Browse map events"));
    expect(props.onToggleEventList).toHaveBeenCalledOnce();
  });

  it("explains event placement, lets it be cancelled, and shows any problem instead", () => {
    const props = setup({ selectedLayer: 3, eventPlacementMode: "create" });
    expect(screen.getByRole("status").textContent).toContain("place the new event");
    fireEvent.click(button("Cancel new event placement"));
    expect(props.onToggleEventPlacement).toHaveBeenCalledWith("create");
    cleanup();
    setup({ selectedLayer: 3, eventPlacementMode: "create" }, "That tile already has an event");
    expect(screen.getByRole("status").textContent).toBe("That tile already has an event");
  });

  it("acts on a selection from the dock and its sheet", () => {
    const props = setup({ ...selection, selectedLayer: 1 });
    fireEvent.click(button("Copy selected tiles"));
    expect(props.onCopyTiles).toHaveBeenCalledOnce();
    fireEvent.click(button("Move selected tiles up"));
    expect(props.onTranslateTiles).toHaveBeenCalledWith(0, -1, "move");
    const openSheet = () => { fireEvent.click(button("More selection actions")); return within(screen.getByRole("dialog", { name: "Selection" })); };
    fireEvent.click(openSheet().getByRole("button", { name: "Copy to layer 3" }));
    expect(props.onCopySelectedTilesToLayer).toHaveBeenCalledWith(2, "preserve");
    expect(screen.queryByRole("dialog")).toBeNull();
    fireEvent.click(openSheet().getByRole("button", { name: "Swap with layer 1" }));
    expect(props.onSwapSelectedLayers).toHaveBeenCalledWith(0);
    const sheet = openSheet();
    fireEvent.change(sheet.getByLabelText("Selection horizontal tile offset"), { target: { value: "x" } });
    expect((sheet.getByRole("button", { name: "Move" }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.change(sheet.getByLabelText("Selection horizontal tile offset"), { target: { value: "-4" } });
    fireEvent.click(sheet.getByRole("button", { name: "Duplicate" }));
    expect(props.onTranslateTiles).toHaveBeenLastCalledWith(-4, 0, "copy");
  });

  it("explains how to select when nothing is selected yet", () => {
    const props = setup({ paintTool: "select" });
    fireEvent.click(button("Select all"));
    expect(props.onSelectAll).toHaveBeenCalledOnce();
  });

  it("changes what is shown from the view sheet, and Escape closes it", () => {
    const props = setup();
    fireEvent.click(button("View options"));
    expect((screen.getByRole("switch", { name: "Layer 1" }) as HTMLInputElement).disabled).toBe(true);
    fireEvent.click(screen.getByRole("switch", { name: "Layer 3" }));
    expect(props.onToggleLayerVisibility).toHaveBeenCalledWith(2, false);
    fireEvent.click(screen.getByRole("switch", { name: "Collision" }));
    expect(props.setShowCollisionOverlay).toHaveBeenCalledWith(true);
    fireEvent.change(screen.getByLabelText("Map zoom"), { target: { value: "2.5" } });
    expect(props.setZoom).toHaveBeenCalledWith(2.5);
    fireEvent.keyDown(window, { key: "Escape" });
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("returns from panning to the tool that was in use", () => {
    const props = setup({ paintTool: "eraser" });
    fireEvent.click(button("Show more paint tools"));
    fireEvent.click(button("Temporarily pan map"));
    expect(props.setPaintTool).toHaveBeenCalledWith("pan");
  });
});
