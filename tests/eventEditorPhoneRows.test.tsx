// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { CommandRow } from "../src/components/EventEditor/parts/CommandRow";
import type { EventCommand } from "../src/types";

afterEach(cleanup);

function row(command: EventCommand) {
  const props = { onClick: vi.fn(), onAddCommand: vi.fn() };
  render(<CommandRow command={command} index={0} selected={false} editing={false} onDoubleClick={vi.fn()}
    onParamChange={vi.fn()} onStopEditing={vi.fn()} onRegisterDraftCommit={vi.fn()} onDraftChange={vi.fn()}
    onDraftCommit={vi.fn()} onDraftCancel={vi.fn()} {...props} />);
  return props;
}

describe("event command rows", () => {
  it("offers adding a command where a branch or the page ends", () => {
    const { onAddCommand, onClick } = row({ code: 0, indent: 1, parameters: [] });
    fireEvent.click(screen.getByRole("button", { name: "Add command to this branch" }));
    expect(onAddCommand).toHaveBeenCalledOnce();
    expect(onClick).not.toHaveBeenCalled();
    cleanup();
    row({ code: 0, indent: 0, parameters: [] });
    expect(screen.getByRole("button", { name: "Add command at the end" })).toBeTruthy();
  });

  it("does not offer it on other commands, or say Else twice", () => {
    row({ code: 411, indent: 0, parameters: [] });
    expect(screen.queryByRole("button")).toBeNull();
    expect(screen.getAllByText("Else")).toHaveLength(1);
  });
});
