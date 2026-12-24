// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MobileWorkspaceBar } from "../src/components/MobileWorkspaceBar";
import { MobileBottomNavigation } from "../src/components/MobileBottomNavigation";

afterEach(cleanup);

function renderActions(overrides: Partial<Parameters<typeof MobileWorkspaceBar>[0]> = {}) {
  const actions = { onShowProjects: vi.fn(), onToggleEditing: vi.fn(), onSaveAll: vi.fn(), onExportZip: vi.fn() };
  const view = render(<MobileWorkspaceBar section="maps" projectName="Shattered"
    mapName="Viridian City" dirtyCount={2} busy={false} editingEnabled={false} {...actions} {...overrides} />);
  return { view, actions };
}
const button = (name: string) => screen.getByRole("button", { name }) as HTMLButtonElement;

describe("phone workspace bar", () => {
  it("puts editing, switching map, Save and Export one tap away on a map", () => {
    const { actions } = renderActions();
    expect(screen.getByText("Viridian City")).toBeTruthy();
    expect(screen.getByRole("status").textContent).toBe("2 unsaved");
    fireEvent.click(button("Enable map editing"));
    fireEvent.click(button("Choose another map"));
    fireEvent.click(button("Save all changes"));
    fireEvent.click(button("Export project ZIP"));
    for (const action of Object.values(actions)) expect(action).toHaveBeenCalledOnce();
  });

  it("says how big the open map is", () => {
    renderActions({ mapSize: { width: 30, height: 24 } });
    expect(screen.getByText(/30 × 24 tiles/)).toBeTruthy();
    expect(screen.getByRole("status").textContent).toBe("2 unsaved");
  });

  it("offers a way back to view only while editing", () => {
    renderActions({ editingEnabled: true });
    expect(button("Switch map to view mode").getAttribute("aria-pressed")).toBe("true");
  });

  it("blocks every action while files are being written, and still says where you are", () => {
    const { actions } = renderActions({ busy: true, dirtyCount: 0 });
    for (const name of ["Save all changes", "Export project ZIP", "Enable map editing", "Choose another map"]) {
      expect(button(name).disabled).toBe(true);
      fireEvent.click(button(name));
    }
    for (const action of Object.values(actions)) expect(action).not.toHaveBeenCalled();
    expect(screen.getByRole("status").textContent).toBe("Saved");
    expect(screen.getByLabelText("Mobile workspace actions").getAttribute("aria-busy")).toBe("true");
  });

  it("shows map actions only on Maps", () => {
    for (const section of ["projects", "settings"] as const) {
      const { unmount } = renderActions({ section }).view;
      expect(button("Export project ZIP")).toBeTruthy();
      expect(screen.getByText("Shattered")).toBeTruthy();
      expect(screen.queryByRole("button", { name: "Enable map editing" })).toBeNull();
      unmount();
    }
  });
});

describe("mobile bottom navigation", () => {
  it("switches functional destinations while announcing the active section", () => {
    const onNavigate = vi.fn();
    const view = render(<MobileBottomNavigation section="projects" hasMap={true} busy={false}
      onNavigate={onNavigate} />);
    expect(screen.getByRole("navigation", { name: "Main navigation" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Projects" }).getAttribute("aria-current")).toBe("page");
    fireEvent.click(screen.getByRole("button", { name: "Maps" }));
    fireEvent.click(screen.getByRole("button", { name: "Sprites" }));
    fireEvent.click(screen.getByRole("button", { name: "Settings" }));
    expect(onNavigate.mock.calls.map(([section]) => section)).toEqual(["maps", "sprites", "settings"]);
    view.rerender(<MobileBottomNavigation section="maps" hasMap={true} busy={false} onNavigate={onNavigate} />);
    expect(screen.getByRole("button", { name: "Maps" }).getAttribute("aria-current")).toBe("page");
  });

  it("guides users to Projects if a map is not loaded, and blocks tabs during Save All", () => {
    const onNavigate = vi.fn();
    const view = render(<MobileBottomNavigation section="projects" hasMap={false} busy={false}
      onNavigate={onNavigate} />);
    const maps = screen.getByRole("button", { name: "Maps" }) as HTMLButtonElement;
    expect(maps.disabled).toBe(true);
    expect(maps.title).toContain("Choose a map");
    fireEvent.click(maps);
    expect(onNavigate).not.toHaveBeenCalled();
    view.rerender(<MobileBottomNavigation section="projects" hasMap={true} busy={true}
      onNavigate={onNavigate} />);
    expect(screen.getByRole("navigation", { name: "Main navigation" }).getAttribute("aria-busy")).toBe("true");
    for (const section of ["Projects", "Maps", "Sprites", "Settings"]) {
      const button = screen.getByRole("button", { name: section }) as HTMLButtonElement;
      expect(button.disabled).toBe(true);
      fireEvent.click(button);
    }
    expect(onNavigate).not.toHaveBeenCalled();
  });
});
