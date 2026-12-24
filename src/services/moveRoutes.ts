import type { EventCommand, MoveCommand, MoveRoute } from "../types";

/** RMXP lists every step of a Set Move Route again as a 509 row below it. */
export const MOVE_STEP_ROW = 509;

export function getDefaultMoveParams(code: number): unknown[] {
  switch (code) {
    case 14: return [0, 0]; // Jump
    case 15: return [4]; // Wait
    case 27: case 28: return [1]; // Switch ON, Switch OFF
    case 29: case 30: return [4]; // Speed, Frequency
    case 41: return ["", 0, 2, 0]; // Graphic
    case 42: return [255]; // Opacity
    case 43: return [0]; // Blending
    case 44: return [{ __class: "RPG::AudioFile", name: "", volume: 80, pitch: 100 }];
    case 45: return [""]; // Script
    default: return [];
  }
}

/** Steps without the code 0 that ends every route. */
export function getMoveSteps(route: MoveRoute): MoveCommand[] {
  return route.list.filter((step) => step.code !== 0);
}

/** Replace the steps and keep the end marker the engine relies on. */
export function setMoveSteps(route: MoveRoute, steps: MoveCommand[]): MoveRoute {
  const end = route.list.find((step) => step.code === 0) ?? createMoveStep(route, 0);
  return { ...route, list: [...steps, end] };
}

/** Routes inside an event command are generic objects and need class names. */
export function createMoveStep(route: MoveRoute, code: number, parameters = getDefaultMoveParams(code)): MoveCommand {
  const step: MoveCommand = { code, parameters };
  return "__class" in route ? { __class: "RPG::MoveCommand", ...step } as MoveCommand : step;
}

export function isMoveRoute(value: unknown): value is MoveRoute {
  return typeof value === "object" && value !== null && Array.isArray((value as MoveRoute).list);
}

/** Make the 509 rows below a Set Move Route match its steps after an edit. */
export function syncMoveRouteRows(list: EventCommand[], index: number): EventCommand[] {
  const command = list[index];
  const route = command?.parameters[1];
  if (command?.code !== 209 || !isMoveRoute(route)) return list;
  let end = index + 1;
  while (list[end]?.code === MOVE_STEP_ROW && list[end].indent === command.indent) end++;
  const rows = getMoveSteps(route).map((step): EventCommand => ({
    code: MOVE_STEP_ROW, indent: command.indent, parameters: [structuredClone(step)],
  }));
  return [...list.slice(0, index + 1), ...rows, ...list.slice(end)];
}
