// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { MapPaintDock } from "../src/components/MapEditor/MapPaintDock";

function setup(overrides = {}) {
  const props = {
    paintTool: "pencil" as const, onSelectTool: vi.fn(), onTogglePan: vi.fn(), onUndo: vi.fn(), onRedo: vi.fn(),
    historyDisabled: false, paletteVisible: false, onTogglePalette: vi.fn(), moreOpen: false,
    onToggleMore: vi.fn(), zoom: 1, onZoom: vi.fn(), onFitMap: vi.fn(), ...overrides,
  };
  render(<MapPaintDock {...props} />);
  return props;
}

afterEach(cleanup);

describe("MapPaintDock", () => {
  it("exposes primary tools, history and palette under existing labels", () => {
    const p = setup();
    expect(screen.getByRole("group", { name: "Paint dock" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Use fill map tool" }));
    expect(p.onSelectTool).toHaveBeenCalledWith("bucket");
    expect(screen.getByRole("button", { name: "Use pen map tool" }).getAttribute("aria-pressed")).toBe("true");
    fireEvent.click(screen.getByRole("button", { name: "Undo tile edit" }));
    expect(p.onUndo).toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Open tile palette" }));
    expect(p.onTogglePalette).toHaveBeenCalled();
  });

  it("shows zoom, pan and extra tools only when More is open", () => {
    expect(setup().onToggleMore).toBeDefined();
    expect(screen.queryByRole("button", { name: "Zoom in while drawing" })).toBeNull();
  });

  it("reveals the secondary row and clamps zoom", () => {
    const p = setup({ moreOpen: true, zoom: 4 });
    expect((screen.getByRole("button", { name: "Zoom in while drawing" }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: "Zoom out while drawing" }));
    expect(p.onZoom).toHaveBeenCalledWith(3.75);
    fireEvent.click(screen.getByRole("button", { name: "Temporarily pan map" }));
    expect(p.onTogglePan).toHaveBeenCalled();
  });
});
