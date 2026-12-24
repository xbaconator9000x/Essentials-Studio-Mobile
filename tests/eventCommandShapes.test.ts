import { describe, expect, it } from "vitest";
import { applyCommandParamEdit } from "../src/services/eventCommandShapes";
import { setMoveSteps, createMoveStep, syncMoveRouteRows } from "../src/services/moveRoutes";
import { getDefaultCommandParams } from "../src/services/eventCommandDefaults";
import { getPickerCommands } from "../src/services/eventCommands";
import type { MoveRoute } from "../src/types";

describe("event command settings", () => {
  it("gives a complete condition when its type changes", () => {
    const variable = applyCommandParamEdit(111, [0, 5, 0], 0, 1);
    expect(variable).toEqual([1, 1, 0, 0, 0]);
    expect(applyCommandParamEdit(111, variable, 4, 1)).toEqual([1, 1, 0, 0, 1]);
    expect(applyCommandParamEdit(111, [0, 5, 0], 0, 2)).toEqual([2, "A", 0]);
    expect(applyCommandParamEdit(111, [0, 5, 0], 0, 12)).toEqual([12, ""]);
    expect(applyCommandParamEdit(111, [4, 3, 0], 2, 1)).toEqual([4, 3, 1, ""]);
  });

  it("keeps the target variables when the operand changes", () => {
    expect(applyCommandParamEdit(122, [7, 9, 1, 0, 50], 3, 2)).toEqual([7, 9, 1, 2, 0, 10]);
    expect(applyCommandParamEdit(122, [7, 9, 1, 2, 0, 10], 3, 1)).toEqual([7, 9, 1, 1, 1]);
  });

  it("does not reset anything when the same choice is picked again", () => {
    expect(applyCommandParamEdit(111, [0, 5, 1], 0, 0)).toEqual([0, 5, 1]);
  });

  it("never points at variable 0, which does not exist", () => {
    expect(applyCommandParamEdit(125, [0, 0, 0], 1, 1)).toEqual([0, 1, 1]);
    expect(applyCommandParamEdit(201, [0, 4, 0, 12, 2, 0], 0, 1)).toEqual([1, 4, 1, 12, 2, 0]);
  });

  it("fills in settings an older command left out, and rejects impossible ones", () => {
    expect(applyCommandParamEdit(201, [0, 4, 1, 2, 2], 5, 1)).toEqual([0, 4, 1, 2, 2, 1]);
    expect(applyCommandParamEdit(301, [3], 2, true)).toEqual([3, false, true]);
    expect(() => applyCommandParamEdit(106, [20], 4, 1)).toThrow("Invalid event command parameter edit");
  });

  it("starts transfers with a fade and forced routes without repeat", () => {
    expect(getDefaultCommandParams(201)[5]).toBe(0);
    expect((getDefaultCommandParams(209)[1] as MoveRoute).repeat).toBe(false);
  });

  it("offers no script template that current Essentials has removed", () => {
    const scripts = getPickerCommands().map((command) => String(command.defaultParams?.[0] ?? "")).join("\n");
    expect(scripts).not.toMatch(/pbHealAll|pbTakeItem|pbHasItem|pbSetBadge|pbHasBadge|pbBattle\(|PBSpecies|\$Trainer|pbFlyToMap|_I\(/);
  });
});

describe("Set Move Route", () => {
  const route = getDefaultCommandParams(209)[1] as MoveRoute;

  it("lists each step below the command, as RMXP does", () => {
    const edited = setMoveSteps(route, [createMoveStep(route, 4), createMoveStep(route, 15)]);
    const list = [
      { code: 209, indent: 1, parameters: [-1, edited] },
      { code: 509, indent: 1, parameters: ["old"] },
      { code: 509, indent: 1, parameters: ["old"] },
      { code: 509, indent: 1, parameters: ["old"] },
      { code: 210, indent: 1, parameters: [] },
    ];
    const synced = syncMoveRouteRows(list, 0);
    expect(synced.map((command) => command.code)).toEqual([209, 509, 509, 210]);
    expect(synced[1].parameters).toEqual([{ __class: "RPG::MoveCommand", code: 4, parameters: [] }]);
    expect(edited.list.at(-1)?.code).toBe(0);
  });

  it("does not add class names to the plain route of an event page", () => {
    const plain: MoveRoute = { repeat: true, skippable: false, list: [{ code: 0, parameters: [] }] };
    expect(setMoveSteps(plain, [createMoveStep(plain, 1)]).list).toEqual([
      { code: 1, parameters: [] }, { code: 0, parameters: [] },
    ]);
  });
});
