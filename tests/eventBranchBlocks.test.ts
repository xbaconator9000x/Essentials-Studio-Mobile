import { describe, expect, it } from "vitest";
import {
  createEventCommandInsertion, cutCommandBlock, deleteEditableCommandBlock, getCommandInsertionIndent,
  getCommandInsertionIndex, getEditableCommandRange, getStructuralCommandRange, moveCommandBlock,
  prepareCommandBlockPaste, syncBranchArms,
} from "../src/components/EventEditor/parts/commandHelpers";
import { hasParamEditor } from "../src/components/EventEditor/CommandParamEditor";
import { getPickerCommands } from "../src/services/eventCommands";
import type { EventCommand } from "../src/types";

const cmd = (code: number, indent: number, ...parameters: unknown[]): EventCommand => ({ code, indent, parameters });
const shape = (list: EventCommand[]) => list.map(({ code, indent }) => [code, indent]);
const labels = (list: EventCommand[]) => list.filter((c) => c.code === 402).map((c) => c.parameters);

/** A Yes/No question inside a conditional, as RPG Maker XP writes it. */
const page = (): EventCommand[] => [
  cmd(111, 0, 0, 1, 0),
  cmd(102, 1, ["Yes", "No"], 2),
  cmd(402, 1, 0, "Yes"), cmd(101, 2, "Great"), cmd(0, 2),
  cmd(402, 1, 1, "No"), cmd(0, 2),
  cmd(404, 1),
  cmd(0, 1),
  cmd(412, 0),
  cmd(0, 0),
];

describe("choices and battle branches", () => {
  it("treats a choice and all its branches as one block, also inside a conditional", () => {
    expect(getStructuralCommandRange(page(), 1)).toEqual({ start: 1, end: 7 });
    expect(getStructuralCommandRange(page(), 0)).toEqual({ start: 0, end: 9 });
  });

  it("deletes, cuts and pastes the branches together with the choice", () => {
    expect(shape(deleteEditableCommandBlock(page(), 1)!.list)).toEqual([[111, 0], [0, 1], [412, 0], [0, 0]]);
    const { clipboard } = cutCommandBlock(page(), 1)!;
    expect(shape(prepareCommandBlockPaste(clipboard, 0))).toEqual([
      [102, 0], [402, 0], [101, 1], [0, 1], [402, 0], [0, 1], [404, 0],
    ]);
  });

  it("never edits a branch marker or a broken choice on its own", () => {
    for (const index of [2, 5, 7]) expect(getEditableCommandRange(page(), index)).toBeNull();
    const broken = page().filter((_, index) => index !== 7);
    expect(getEditableCommandRange(broken, 1)).toBeNull();
    expect(getCommandInsertionIndex(broken, 3)).toBe(-1);
    expect(syncBranchArms(broken, 1)).toBe(broken);
  });

  it("inserts inside a branch and after the end of the choice", () => {
    expect([getCommandInsertionIndex(page(), 5), getCommandInsertionIndent(page(), 5)]).toEqual([6, 2]);
    expect([getCommandInsertionIndex(page(), 3), getCommandInsertionIndent(page(), 3)]).toEqual([4, 2]);
    expect([getCommandInsertionIndex(page(), 7), getCommandInsertionIndent(page(), 7)]).toEqual([8, 1]);
  });

  it("moves other commands past a whole choice", () => {
    const list = [cmd(106, 0, 5), ...createEventCommandInsertion(102, 0), cmd(0, 0)];
    expect(moveCommandBlock(list, 0, "down")!.list.at(-2)?.code).toBe(106);
  });

  it("creates new choices and battles complete", () => {
    expect(shape(createEventCommandInsertion(102, 1))).toEqual([
      [102, 1], [402, 1], [0, 2], [402, 1], [0, 2], [404, 1],
    ]);
    expect(shape(createEventCommandInsertion(301, 0))).toEqual([[301, 0]]);
    expect(shape(createEventCommandInsertion(301, 0, [1, true, true]))).toEqual([
      [301, 0], [601, 0], [0, 1], [602, 0], [0, 1], [603, 0], [0, 1], [604, 0],
    ]);
  });

  it("keeps branch contents while choices are renamed, added and given a cancel branch", () => {
    const list = page();
    list[1] = cmd(102, 1, ["Sure", "No", "Maybe"], 5);
    const next = syncBranchArms(list, 1);
    expect(labels(next)).toEqual([[0, "Sure"], [1, "No"], [2, "Maybe"]]);
    expect(next[3]).toEqual(cmd(101, 2, "Great"));
    expect(next.filter((c) => c.code === 403)).toHaveLength(1);
    expect(getStructuralCommandRange(next, 0)).not.toBeNull();
  });

  it("drops an empty branch with its choice but never one that holds commands", () => {
    const list = page();
    list[1] = cmd(102, 1, ["", ""], 2);
    const next = syncBranchArms(list, 1);
    expect(next[1].parameters[0]).toEqual([""]);
    expect(labels(next)).toEqual([[0, ""]]);
    expect(next).toContainEqual(cmd(101, 2, "Great"));

    const used = page();
    used.splice(6, 0, cmd(101, 2, "Oh"));
    used[1] = cmd(102, 1, ["Yes", ""], 2);
    expect(syncBranchArms(used, 1)).toContainEqual(cmd(101, 2, "Oh"));
  });

  it("adds and removes battle branches with their settings", () => {
    const withLose = syncBranchArms([cmd(301, 0, 1, false, true), cmd(0, 0)], 0);
    expect(shape(withLose)).toEqual([[301, 0], [601, 0], [0, 1], [603, 0], [0, 1], [604, 0], [0, 0]]);
    withLose[0] = cmd(301, 0, 1, false, false);
    expect(shape(syncBranchArms(withLose, 0))).toEqual([[301, 0], [0, 0]]);
  });

  it("completes a choice that was saved without branches", () => {
    expect(shape(syncBranchArms([cmd(102, 0, ["A"], 0), cmd(0, 0)], 0))).toEqual([
      [102, 0], [402, 0], [0, 1], [404, 0], [0, 0],
    ]);
  });

  it("removes shop items and move route rows with their command", () => {
    const list = [cmd(302, 0, 0, 1), cmd(605, 0, 0, 2), cmd(605, 0, 0, 3), cmd(0, 0)];
    expect(shape(deleteEditableCommandBlock(list, 1)!.list)).toEqual([[0, 0]]);
    expect(getCommandInsertionIndex(list, 0)).toBe(3);
  });

  it("gives every command with a parameter editor something to edit", () => {
    const empty = getPickerCommands()
      // 221, Prepare for Transition, has no settings in RPG Maker XP.
      .filter(({ code }) => code !== 221 && hasParamEditor(code))
      .filter(({ code, defaultParams }) => createEventCommandInsertion(code, 0, defaultParams)[0].parameters.length === 0);
    expect(empty.map(({ code }) => code)).toEqual([]);
  });
});
