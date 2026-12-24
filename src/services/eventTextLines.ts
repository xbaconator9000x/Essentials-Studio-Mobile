import type { EventCommand } from "../types";

/**
 * RMXP keeps the first line of a message in the Show Text command itself and
 * further lines in the 401 commands below it. Earlier versions of this app
 * wrote an empty RPG Maker VX style header ("", 0, 0, 2) with all text below,
 * so an empty header followed by text is not counted as a blank first line.
 */
export function hasEmptyTextHeader(parent: EventCommand, continuations: number): boolean {
  return parent.code === 101 && continuations > 0
    && parent.parameters.length > 1 && !parent.parameters[0];
}

/** Every line of a Show Text, Comment or Script block, in order. */
export function getTextLines(parent: EventCommand, continuations: readonly EventCommand[]): string[] {
  const below = continuations.map((command) => String(command.parameters[0] ?? ""));
  return hasEmptyTextHeader(parent, continuations.length)
    ? below : [String(parent.parameters[0] ?? ""), ...below];
}
