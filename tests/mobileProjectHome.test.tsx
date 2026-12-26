// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { MobileProjectHome } from "../src/components/MobileProjectHome";
import { describeUnsaved } from "../src/services/unsavedSummary";

afterEach(cleanup);

const mapName = (id: number) => (id === 12 ? "Route 1" : `map ${id}`);

describe("unsaved summary", () => {
  it("names each kind of editor in plain words", () => {
    expect(describeUnsaved([
      "map-12", "event-/data/my-project-2-12-7", "scripts", "db-CommonEvents.rxdata",
      "pbs-trainer_types.txt", "pbs-settings", "workshop:Pokemon/Front/EEVEE.png",
    ], mapName)).toEqual([
      "Tiles in Route 1", "Event 7 in Route 1", "Ruby scripts", "Common Events database",
      "PBS trainer types", "Game settings", "Sprite",
    ]);
  });

  it("still reports an editor it does not know", () => {
    expect(describeUnsaved(["new-editor"], mapName)).toEqual(["Other changes"]);
  });
});

describe("phone project home", () => {
  const setup = (unsaved: string[], currentMapId: number | null = 12) => {
    const props = { onContinue: vi.fn(), onSave: vi.fn(), onOpenPbs: vi.fn(), onOpenDatabase: vi.fn(), onOpenScripts: vi.fn(), onOpenSprites: vi.fn(), onFind: vi.fn(), onCheck: vi.fn() };
    render(<MobileProjectHome currentMapId={currentMapId} currentMapName="Route 1" thumbnails={null}
      unsaved={unsaved} busy={false} {...props} />);
    return props;
  };

  it("opens the data editors, even before a map has been opened", () => {
    const props = setup([], null);
    fireEvent.click(screen.getByRole("button", { name: /Game data/ }));
    fireEvent.click(screen.getByRole("button", { name: /Scripts/ }));
    expect(props.onOpenPbs).toHaveBeenCalledOnce();
    expect(props.onOpenScripts).toHaveBeenCalledOnce();
  });

  it("returns to the open map and hides the unsaved card when everything is saved", () => {
    const { onContinue } = setup([]);
    fireEvent.click(screen.getByRole("button", { name: "Continue editing map 12" }));
    expect(onContinue).toHaveBeenCalledOnce();
    expect(screen.queryByRole("button", { name: "Save now" })).toBeNull();
  });

  it("lists unsaved work with a save button, even with no map open", () => {
    const { onSave } = setup(["Ruby scripts"], null);
    expect(screen.getByText("Ruby scripts")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Save now" }));
    expect(onSave).toHaveBeenCalledOnce();
  });
});
