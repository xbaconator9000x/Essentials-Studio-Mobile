// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { MapToolbar, type MapToolbarProps } from "../src/components/MapEditor/MapToolbar";
import { mapControlProps, selection } from "./mapControlsProps";

afterEach(() => { cleanup(); window.localStorage.clear(); });

function setup(overrides: Partial<MapToolbarProps> = {}) {
  const props = mapControlProps(overrides);
  render(<MapToolbar {...props} />);
  return props;
}
const button = (name: string) => screen.getByRole("button", { name }) as HTMLButtonElement;

describe("desktop map toolbar", () => {
  it("keeps tools, history and layers when collapsed, and remembers the choice", () => {
    setup();
    expect(screen.getByRole("checkbox", { name: "Show collision overlay" })).toBeTruthy();
    fireEvent.click(button("Tools ▾"));
    cleanup();
    const props = setup();
    expect(screen.queryByRole("checkbox", { name: "Show collision overlay" })).toBeNull();
    fireEvent.click(button("Fill"));
    expect(props.setPaintTool).toHaveBeenCalledWith("bucket");
    fireEvent.click(button("Undo tile edit"));
    expect(props.onUndo).toHaveBeenCalledOnce();
    fireEvent.click(button("Tools ▸"));
    expect(screen.getByRole("checkbox", { name: "Show collision overlay" })).toBeTruthy();
  });

  it("shows a hidden layer before selecting it, and leaves visible ones alone", () => {
    const props = setup({ showLayers: [true, false, true] });
    fireEvent.click(button("Layer 2"));
    expect(props.onToggleLayerVisibility).toHaveBeenCalledWith(1, true);
    fireEvent.click(button("Layer 3"));
    fireEvent.click(button("Events layer"));
    expect(props.onToggleLayerVisibility).toHaveBeenCalledOnce();
    expect(props.setSelectedLayer.mock.calls).toEqual([[1], [2], [3]]);
  });

  it("moves, mirrors and copies a selection", () => {
    const props = setup({ ...selection, selectedLayer: 1 });
    fireEvent.change(screen.getByLabelText("Selection horizontal tile offset"), { target: { value: "0" } });
    expect(button("Move selection by tile offset").disabled).toBe(true);
    fireEvent.change(screen.getByLabelText("Selection vertical tile offset"), { target: { value: "-3" } });
    fireEvent.click(button("Duplicate selection by tile offset"));
    expect(props.onTranslateTiles).toHaveBeenCalledWith(0, -3, "copy");
    fireEvent.click(button("Mirror selected tiles vertically"));
    expect(props.onMirrorSelectedTiles).toHaveBeenCalledWith("vertical");
    fireEvent.click(button("Copy selected tiles to layer 1"));
    expect(props.onCopySelectedTilesToLayer).toHaveBeenCalledWith(0, "preserve");
    fireEvent.click(button("Clear selected map tiles"));
    expect(props.onClearTiles).toHaveBeenCalledOnce();
  });

  it("offers no editing on a read-only map", () => {
    setup({ ...selection, readOnly: true });
    expect(screen.queryByRole("button", { name: "Pen" })).toBeNull();
    expect(screen.queryByRole("group", { name: "Tile selection actions" })).toBeNull();
    expect(button("Undo tile edit").disabled).toBe(true);
    expect(screen.queryByRole("button", { name: "Place new map event" })).toBeNull();
  });

  it("reaches events, zoom and the event list", () => {
    const props = setup({ hasClipboardEvent: true });
    fireEvent.click(button("Place copied map event"));
    expect(props.onToggleEventPlacement).toHaveBeenCalledWith("paste");
    fireEvent.click(button("Events (3)"));
    expect(props.onToggleEventList).toHaveBeenCalledOnce();
    fireEvent.click(button("Zoom in map"));
    expect(props.setZoom).toHaveBeenCalledWith(1.25);
    fireEvent.click(button("Fit entire map to viewport"));
    expect(props.onFitMap).toHaveBeenCalledOnce();
  });
});
