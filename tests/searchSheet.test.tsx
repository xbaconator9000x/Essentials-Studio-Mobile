// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SearchSheet } from "../src/components/shared/SearchSheet";
import { NamedIdField } from "../src/components/shared/NamedIdField";
import { getSuggestedCommands, rememberCommand, searchCommands } from "../src/services/recentCommands";
import { getPickerCommands } from "../src/services/eventCommands";

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
const items = Array.from({ length: 5000 }, (_, i) => ({ id: i + 1, name: i === 4321 ? "Lighthouse open" : `Flag ${i + 1}` }));

describe("search sheet", () => {
  it("finds by name or padded number and renders only part of a huge list", () => {
    const onPick = vi.fn();
    render(<SearchSheet title="Choose switch" items={items} value={1} onPick={onPick} onClose={vi.fn()} />);
    expect(screen.getAllByRole("button").length).toBeLessThan(60);
    const search = screen.getByRole("searchbox");
    fireEvent.change(search, { target: { value: "open light" } });
    fireEvent.click(screen.getByRole("button", { name: /Lighthouse open/ }));
    expect(onPick).toHaveBeenCalledWith(4322);
    fireEvent.change(search, { target: { value: "0007" } });
    expect(screen.getByRole("button", { name: /Flag 7$/ })).toBeTruthy();
  });

  it("closes on back without closing the screen under it", () => {
    const under = vi.fn();
    window.addEventListener("keydown", under);
    const onClose = vi.fn();
    render(<SearchSheet title="Choose switch" items={items} value={1} onPick={vi.fn()} onClose={onClose} />);
    window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }));
    expect(onClose).toHaveBeenCalledOnce();
    expect(under).not.toHaveBeenCalled();
    window.removeEventListener("keydown", under);
  });
});

describe("named id field", () => {
  const field = (onChange = vi.fn()) => {
    render(<NamedIdField label="Switch 1 ID" names={["", "Gate", ""]} value={1} fallbackLabel="Switch" onChange={onChange} />);
    return onChange;
  };

  it("is a dropdown on wide screens", () => {
    const onChange = field();
    fireEvent.change(screen.getByRole("combobox", { name: "Switch 1 ID" }), { target: { value: "2" } });
    expect(onChange).toHaveBeenCalledWith(2);
  });

  it("opens the searchable list on phones", () => {
    vi.stubGlobal("matchMedia", () => ({ matches: true, addEventListener() {}, removeEventListener() {} }));
    const onChange = field();
    fireEvent.click(screen.getByRole("button", { name: "Switch 1 ID: Gate" }));
    fireEvent.click(screen.getByRole("button", { name: /Unnamed/ }));
    expect(onChange).toHaveBeenCalledWith(2);
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});

describe("command suggestions and search", () => {
  beforeEach(() => localStorage.clear());
  const named = (name: string) => getPickerCommands().find((command) => command.name === name)!;

  it("starts with common commands and puts recent ones first", () => {
    expect(getSuggestedCommands()[0].name).toBe("Show Text");
    rememberCommand(named("Screen Shake"));
    rememberCommand(named("PE: Trainer Battle"));
    expect(getSuggestedCommands().slice(0, 3).map((command) => command.name))
      .toEqual(["PE: Trainer Battle", "Screen Shake", "Show Text"]);
  });

  it("ignores damaged storage", () => {
    localStorage.setItem("essentials-studio:recent-event-commands", "{oops");
    expect(getSuggestedCommands()[0].name).toBe("Show Text");
  });

  it("ranks names over descriptions and matches words in any order", () => {
    const search = (query: string) => searchCommands(query, getPickerCommands()).map((command) => command.name);
    expect(search("wait")[0]).toBe("Wait");
    expect(search("player transfer")[0]).toBe("Transfer Player");
    expect(search("give")[0]).toMatch(/^PE: Give/);
    expect(search("nothing like this")).toEqual([]);
  });
});
