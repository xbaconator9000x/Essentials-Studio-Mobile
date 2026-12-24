import { getDefaultCommandParams } from "./eventCommandDefaults.ts";

/** Full settings for each kind of Conditional Branch, by its first parameter. */
const CONDITIONS: Record<number, unknown[]> = {
  0: [0, 1, 0],
  1: [1, 1, 0, 0, 0],
  2: [2, "A", 0],
  3: [3, 60, 0],
  4: [4, 1, 0],
  5: [5, 0, 0],
  6: [6, -1, 2],
  7: [7, 100, 0],
  8: [8, 1],
  9: [9, 1],
  10: [10, 1],
  11: [11, 13],
  12: [12, ""],
};

/** Control Variables settings that follow the operand type. */
const VARIABLE_OPERANDS: Record<number, unknown[]> = {
  0: [0], 1: [1], 2: [0, 10], 3: [1], 4: [1, 0], 5: [0, 0], 6: [-1, 0], 7: [0],
};

const MAP_SETTINGS: Record<number, unknown[]> = {
  0: [0, "", 0],
  1: [1, "", 0, 64, 0, 200, 0, 0],
  2: [2, ""],
};

/** Where "constant or variable" sits: [type parameter, value parameter]. */
const OPERANDS: Record<number, [number, number]> = {
  125: [1, 2], 126: [2, 3], 127: [2, 3], 128: [2, 3],
  311: [2, 3], 312: [2, 3], 315: [2, 3], 316: [2, 3], 317: [3, 4],
  331: [2, 3], 332: [2, 3], 338: [2, 3],
};

/** Settings to start from when this edit changes what the command means. */
function reshape(code: number, params: readonly unknown[], index: number, value: unknown): unknown[] | null {
  if (value === params[index]) return null;
  const kind = Number(value);
  if (code === 111) {
    if (index === 0) return CONDITIONS[kind] ? [...CONDITIONS[kind]] : null;
    if (params[0] === 4 && index === 2) return [4, params[1], kind, ...(kind === 0 ? [] : [kind === 1 ? "" : 1])];
    if (params[0] === 5 && index === 2) return [5, params[1], kind, ...(kind === 0 ? [] : [1])];
  }
  if (code === 122 && index === 3 && VARIABLE_OPERANDS[kind]) {
    return [...params.slice(0, 3), kind, ...VARIABLE_OPERANDS[kind]];
  }
  if (code === 204 && index === 0 && MAP_SETTINGS[kind]) return [...MAP_SETTINGS[kind]];
  return null;
}

/** Variables are numbered from 1, so a constant 0 cannot carry over. */
function repairVariableIds(code: number, params: unknown[], index: number, value: unknown): void {
  const ids: number[] = [];
  if (value === 1) {
    if (code === 111 && params[0] === 1 && index === 2) ids.push(3);
    if (code === 201 && index === 0) ids.push(1, 2, 3);
    if (code === 202 && index === 1) ids.push(2, 3);
    if ((code === 231 || code === 232) && index === 3) ids.push(4, 5);
    if (OPERANDS[code]?.[0] === index) ids.push(OPERANDS[code][1]);
  }
  for (const id of ids) {
    if (typeof params[id] !== "number" || (params[id] as number) < 1) params[id] = 1;
  }
}

/**
 * Change one setting of an event command. Switching what kind of command it is
 * (say, a condition from Switch to Variable) replaces the settings below it
 * with a complete valid set, and settings an old project left out are filled
 * in, so the game never meets a half-specified command.
 */
export function applyCommandParamEdit(
  code: number, params: readonly unknown[], index: number, value: unknown,
): unknown[] {
  const reshaped = reshape(code, params, index, value);
  if (reshaped) return reshaped;
  const complete = code === 111 ? CONDITIONS[Number(params[0])] ?? []
    : code === 204 ? MAP_SETTINGS[Number(params[0])] ?? []
      : code === 122 ? [1, 1, 0, 0, ...(VARIABLE_OPERANDS[Number(params[3])] ?? [])]
        : getDefaultCommandParams(code);
  if (!Number.isInteger(index) || index < 0 || index >= Math.max(params.length, complete.length)) {
    throw new TypeError("Invalid event command parameter edit");
  }
  const next = [...params];
  while (next.length < index) next.push(structuredClone(complete[next.length]));
  next[index] = value;
  repairVariableIds(code, next, index, value);
  return next;
}
