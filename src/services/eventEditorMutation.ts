import type { EventPage } from "../types";
import { applyCommandParamEdit } from "./eventCommandShapes.ts";

export function updateEventCommandParam(
  page: EventPage,
  commandIndex: number,
  paramIndex: number,
  value: unknown,
): EventPage {
  const command = page.list[commandIndex];
  if (
    !command ||
    !Number.isInteger(commandIndex) ||
    commandIndex < 0
  ) {
    throw new TypeError("Invalid event command parameter edit");
  }
  const list = [...page.list];
  list[commandIndex] = {
    ...command,
    parameters: applyCommandParamEdit(command.code, command.parameters, paramIndex, value),
  };
  return { ...page, list };
}
