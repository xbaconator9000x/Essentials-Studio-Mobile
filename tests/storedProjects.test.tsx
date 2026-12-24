// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { StoredProjects } from "../src/components/StoredProjects";
import { formatBytes } from "../src/services/formatBytes";
import * as archive from "../src/services/archiveApi";
import * as dialog from "../src/services/editorDialog";
import { forgetProjectPath, getLastProjectPath, getRecentProjectPaths, rememberRecentProjectPath } from "../src/services/recentProject";

const PROJECTS = [
  { path: "/p/import-1-1", name: "Opal", bytes: 812_000_000, modified: 2_000 },
  { path: "/p/import-1-2", name: "Old Opal", bytes: 300, modified: 1_000 },
];

beforeEach(() => { vi.spyOn(archive, "listStoredProjects").mockResolvedValue(PROJECTS); });
afterEach(() => { cleanup(); vi.restoreAllMocks(); window.localStorage.clear(); });

async function setup() {
  const props = { currentPath: "/p/import-1-1/", disabled: false, onOpen: vi.fn(), onDeleted: vi.fn() };
  render(<StoredProjects {...props} />);
  await screen.findByText("Old Opal");
  return props;
}

describe("projects kept on the phone", () => {
  it("opens another copy, and never offers to delete the open one", async () => {
    const props = await setup();
    expect(screen.getByText(/Open now · 812 MB/)).toBeTruthy();
    expect(screen.getAllByRole("button", { name: /^Delete/ })).toHaveLength(1);
    fireEvent.click(screen.getByText("Old Opal"));
    expect(props.onOpen).toHaveBeenCalledWith("/p/import-1-2");
  });

  it("deletes only after a yes", async () => {
    const confirm = vi.spyOn(dialog, "confirmEditor").mockResolvedValue(false);
    const remove = vi.spyOn(archive, "deleteStoredProject").mockResolvedValue();
    const props = await setup();
    fireEvent.click(screen.getByRole("button", { name: /^Delete/ }));
    await waitFor(() => expect(confirm).toHaveBeenCalledOnce());
    expect(remove).not.toHaveBeenCalled();
    confirm.mockResolvedValue(true);
    fireEvent.click(screen.getByRole("button", { name: /^Delete/ }));
    await waitFor(() => expect(props.onDeleted).toHaveBeenCalledWith("/p/import-1-2"));
  });

  it("says so when a copy could not be deleted", async () => {
    vi.spyOn(dialog, "confirmEditor").mockResolvedValue(true);
    vi.spyOn(archive, "deleteStoredProject").mockRejectedValue("in use");
    const props = await setup();
    fireEvent.click(screen.getByRole("button", { name: /^Delete/ }));
    expect((await screen.findByRole("alert")).textContent).toContain("in use");
    expect(props.onDeleted).not.toHaveBeenCalled();
  });

  it("shows the ordinary recent list where the app keeps no copies", async () => {
    vi.mocked(archive.listStoredProjects).mockResolvedValue([]);
    render(<StoredProjects currentPath={null} disabled={false} onOpen={vi.fn()} onDeleted={vi.fn()} fallback={<p>Recent</p>} />);
    expect(await screen.findByText("Recent")).toBeTruthy();
  });

  it("forgets a deleted project, falling back to the one before it", () => {
    rememberRecentProjectPath("/p/a");
    rememberRecentProjectPath("/p/b");
    forgetProjectPath("/p/b/");
    expect(getRecentProjectPaths()).toEqual(["/p/a"]);
    expect(getLastProjectPath()).toBe("/p/a");
    forgetProjectPath("/p/a");
    expect(getLastProjectPath()).toBeNull();
  });

  it("writes sizes people can read", () => {
    expect([300, 4_600_000, 1_250_000_000].map(formatBytes)).toEqual(["Under 1 MB", "5 MB", "1.3 GB"]);
  });
});
