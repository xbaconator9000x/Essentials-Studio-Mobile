import { getDefaultCommandParams } from "../../../services/eventCommandDefaults.ts";
import type { EventCommand } from "../../../types";

/** Maps parent command codes to their continuation codes */
export const PARENT_CONT: Record<number, number> = { 101: 401, 108: 408, 355: 655 };

export type VisualBlock =
  | { kind: "single"; rawIndex: number; cmd: EventCommand }
  | { kind: "multi"; rawIndex: number; cmd: EventCommand; contIndices: number[]; contCmds: EventCommand[] };

/** Groups parent commands with their continuations into visual blocks */
export function toVisualBlocks(list: EventCommand[]): VisualBlock[] {
  const blocks: VisualBlock[] = [];
  let i = 0;
  while (i < list.length) {
    const cmd = list[i];
    const contCode = PARENT_CONT[cmd.code];
    if (contCode !== undefined) {
      const contIndices: number[] = [];
      const contCmds: EventCommand[] = [];
      let j = i + 1;
      // RMXP continuations belong only to the parent command's indentation.
      // A same-code command at a different depth must remain an independent entry.
      while (j < list.length && list[j].code === contCode && list[j].indent === cmd.indent) {
        contIndices.push(j);
        contCmds.push(list[j]);
        j++;
      }
      if (contIndices.length > 0 || cmd.code === 101) {
        blocks.push({ kind: "multi", rawIndex: i, cmd, contIndices, contCmds });
        i = j;
        continue;
      }
    }
    blocks.push({ kind: "single", rawIndex: i, cmd });
    i++;
  }
  return blocks;
}

/** Returns the last raw index occupied by the block starting at `index` */
export function getBlockEnd(list: EventCommand[], index: number): number {
  const contCode = PARENT_CONT[list[index]?.code ?? -1];
  if (contCode === undefined) return index;
  let j = index + 1;
  while (j < list.length && list[j].code === contCode && list[j].indent === list[index].indent) j++;
  return j - 1;
}

/** Continuations shown as their own rows, but still owned by the command above. */
const ROW_CONTINUATIONS: Record<number, number> = { 209: 509, 302: 605 };

function getRowContinuationRange(list: EventCommand[], index: number): { start: number; end: number } | null {
  let start = index;
  while (start > 0 && Object.values(ROW_CONTINUATIONS).includes(list[start].code)
    && list[start - 1].indent === list[index].indent) start--;
  const continuation = ROW_CONTINUATIONS[list[start].code];
  if (continuation === undefined) return null;
  let end = start;
  while (list[end + 1]?.code === continuation && list[end + 1].indent === list[start].indent) end++;
  return end >= index ? { start, end } : null;
}

export function getCommandBlockRange(
  list: EventCommand[],
  index: number,
): { start: number; end: number } | null {
  if (!Number.isInteger(index) || index < 0 || index >= list.length) return null;
  const rows = getRowContinuationRange(list, index);
  if (rows) return rows;
  for (const block of toVisualBlocks(list)) {
    const end = block.kind === "multi" ? block.contIndices.at(-1) ?? block.rawIndex : block.rawIndex;
    if (index >= block.rawIndex && index <= end) {
      return { start: block.rawIndex, end };
    }
  }
  return null;
}

/**
 * RMXP commands that own indented branches. Every branch ends with its own
 * code 0 one level deeper, and `close` ends the whole block.
 * Choices and battles start each branch with a marker, so their first marker
 * follows the opener directly. A battle that cannot be escaped or lost has no
 * branches at all and is then an ordinary command.
 */
interface BranchBlock { close: number; arms: ReadonlySet<number>; startsWithArm: boolean }
const BRANCH_BLOCKS: ReadonlyMap<number, BranchBlock> = new Map([
  [111, { close: 412, arms: new Set([411]), startsWithArm: false }],
  [112, { close: 413, arms: new Set<number>(), startsWithArm: false }],
  [102, { close: 404, arms: new Set([402, 403]), startsWithArm: true }],
  [301, { close: 604, arms: new Set([601, 602, 603]), startsWithArm: true }],
]);
const ARM_CODES: ReadonlySet<number> = new Set([411, 402, 403, 601, 602, 603]);
const CLOSE_CODES: ReadonlySet<number> = new Set([412, 413, 404, 604]);

/** The block kind opened at `index`, or null for an ordinary command. */
function getOpenedBlock(list: readonly EventCommand[], index: number): BranchBlock | null {
  const block = BRANCH_BLOCKS.get(list[index]?.code);
  if (!block) return null;
  if (!block.startsWithArm) return block;
  const next = list[index + 1];
  return next && next.indent === list[index].indent && (block.arms.has(next.code) || next.code === block.close)
    ? block : null;
}

/** Select an entire balanced branch block when its opening command is
 * selected. A malformed structure is never modified. Nested structures and
 * branch markers are retained as part of the parent's subtree.
 */
export function getStructuralCommandRange(
  list: EventCommand[], index: number,
): { start: number; end: number } | null {
  const opened = getOpenedBlock(list, index);
  if (!opened) return null;
  const baseIndent = list[index].indent;
  // Track the exact opener depth and type. RMXP branch markers have their
  // own indentation; accepting merely matching code numbers can silently
  // transplant an incorrectly nested Else/End/Repeat into another event.
  interface Frame { block: BranchBlock; indent: number; seen: Set<number>; terminated: boolean; awaitingArm: boolean }
  const frame = (block: BranchBlock, indent: number): Frame =>
    ({ block, indent, seen: new Set(), terminated: false, awaitingArm: block.startsWithArm });
  const stack = [frame(opened, baseIndent)];
  for (let i = index + 1; i < list.length; i++) {
    const cmd = list[i];
    const current = stack[stack.length - 1];
    // Each branch must end in its own code 0 before the next marker. A
    // matching end marker alone does not make an RMXP branch serializable.
    if (ARM_CODES.has(cmd.code)) {
      if (!current.block.arms.has(cmd.code) || cmd.indent !== current.indent
        || !(current.awaitingArm || current.terminated)) return null;
      // Only "When [choice]" may repeat.
      if (cmd.code !== 402 && current.seen.has(cmd.code)) return null;
      current.seen.add(cmd.code);
      current.awaitingArm = false;
      current.terminated = false;
    } else if (CLOSE_CODES.has(cmd.code)) {
      if (cmd.code !== current.block.close || cmd.indent !== current.indent || !current.terminated) return null;
      stack.pop();
      if (stack.length === 0) return { start: index, end: i };
    } else {
      // Every other command sits exactly one level below its opener, inside a
      // branch that has not ended. Anything else is a malformed RMXP tree.
      if (current.awaitingArm || current.terminated || cmd.indent !== current.indent + 1) return null;
      const nested = getOpenedBlock(list, i);
      if (nested) stack.push(frame(nested, cmd.indent));
      else if (cmd.code === 0) current.terminated = true;
    }
  }
  return null;
}

/** Add an Else arm to an existing complete RMXP conditional, without touching
 * the Then arm or reusing Marshal source indices. Reject nested/malformed
 * selections and existing Else arms rather than producing duplicate markers.
 */
export function addConditionalElseArm(
  list: EventCommand[], index: number,
): { list: EventCommand[]; selectedIndex: number } | null {
  if (list[index]?.code !== 111) return null;
  const range = getStructuralCommandRange(list, index);
  if (!range) return null;
  const depth = list[index].indent;
  let nestedDepth = 0;
  for (let i = index + 1; i < range.end; i++) {
    const code = list[i].code;
    if (code === 111 || code === 112) nestedDepth++;
    else if (code === 412 || code === 413) nestedDepth--;
    else if (code === 411 && nestedDepth === 0) return null;
  }
  const close = range.end;
  // RMXP conditional branches terminate their Then child list with a code-zero
  // command at exactly one deeper indentation. Without that marker, adding an
  // Else would serialize an invalid branch even if its 412 marker is balanced.
  const thenTerminator = list[close - 1];
  if (thenTerminator?.code !== 0 || thenTerminator.indent !== depth + 1) return null;
  const insertion: EventCommand[] = [
    { code: 411, indent: depth, parameters: [] },
    { code: 0, indent: depth + 1, parameters: [] },
  ];
  return {
    list: [...list.slice(0, close), ...insertion, ...list.slice(close)],
    selectedIndex: close,
  };
}

/** Remove only an empty Else arm. Nonempty Else bodies must be edited
 * explicitly so a toolbar action cannot silently discard event commands.
 * Preserve all original Then commands and their Marshal source identities.
 */
export function removeEmptyConditionalElseArm(
  list: EventCommand[], index: number,
): { list: EventCommand[]; selectedIndex: number } | null {
  if (list[index]?.code !== 111) return null;
  const range = getStructuralCommandRange(list, index);
  if (!range) return null;
  const depth = list[index].indent;
  let nested = 0;
  for (let i = index + 1; i < range.end; i++) {
    const cmd = list[i];
    if (cmd.code === 111 || cmd.code === 112) nested++;
    else if (cmd.code === 412 || cmd.code === 413) nested--;
    else if (cmd.code === 411 && nested === 0) {
      // Only an immediately adjacent child-list terminator is an empty arm.
      const empty = list[i + 1];
      if (empty?.code !== 0 || empty.indent !== depth + 1 || i + 2 !== range.end) return null;
      return {
        list: [...list.slice(0, i), ...list.slice(i + 2)],
        selectedIndex: index,
      };
    }
  }
  return null;
}

export function getEditableCommandRange(
  list: EventCommand[], index: number,
): { start: number; end: number } | null {
  if (!Number.isInteger(index) || index < 0 || index >= list.length) return null;
  const structural = getStructuralCommandRange(list, index);
  if (structural) return structural;
  // Never fall back to a single command for part of a branch block: removing
  // or moving it alone would orphan the rest.
  if (getOpenedBlock(list, index) || STRUCTURAL_EVENT_CODES.has(list[index].code)) return null;
  return getCommandBlockRange(list, index);
}

/** The command that opened the block at the given depth, looking back from
 * `index`. Markers such as Else and When belong to that same opener. */
function findOpener(list: EventCommand[], index: number, openerIndent: number): number {
  for (let i = index - 1; i >= 0; i--) {
    if (list[i].indent > openerIndent || (ARM_CODES.has(list[i].code) && list[i].indent === openerIndent)) continue;
    return getOpenedBlock(list, i) && list[i].indent === openerIndent ? i : -1;
  }
  return -1;
}

/** Every block around a nested command must be complete, up to the page level.
 * A sound inner block inside a broken outer one is still not safe to edit. */
function hasBalancedAncestors(list: EventCommand[], index: number): boolean {
  let child = index;
  while (list[child].indent > 0) {
    const opener = findOpener(list, child, list[child].indent - 1);
    if (opener === -1) return false;
    const range = getStructuralCommandRange(list, opener);
    if (!range || range.end <= child) return false;
    child = opener;
  }
  return true;
}

export function getCommandInsertionIndex(list: EventCommand[], selectedIndex: number): number {
  // RMXP uses code 0 inside nested branches as well as at the end of a page.
  // Only the final top-level terminator bounds insertion; the first code 0
  // can occur halfway through a valid conditional/loop script.
  const last = list.length - 1;
  const endIndex = last >= 0 && list[last].code === 0 && list[last].indent === 0
    ? last : -1;
  if (!Number.isInteger(selectedIndex) || selectedIndex < 0 || selectedIndex >= list.length) {
    return endIndex === -1 ? list.length : endIndex;
  }
  if (list[selectedIndex].code === 0) {
    // The final page sentinel is always a legal insertion boundary. A nested
    // child-list terminator is only legal when it belongs to a fully balanced
    // enclosing conditional/loop. Otherwise a paste can silently extend a
    // malformed RMXP branch and make its corruption harder to repair.
    if (selectedIndex === endIndex) return selectedIndex;
    if (list[selectedIndex].indent === 0) return -1;
    return hasBalancedAncestors(list, selectedIndex) ? selectedIndex : -1;
  }
  // Nested ordinary commands also require a valid enclosing control-flow tree.
  // Previously selecting a child (rather than its opener or terminator) could
  // bypass structural validation and splice into an incomplete Then/Else/loop.
  if (list[selectedIndex].indent > 0 && !hasBalancedAncestors(list, selectedIndex)) return -1;
  // At an end marker, insert after the block. At Else, When or If Win, insert
  // as the first command of that branch.
  const selectedCode = list[selectedIndex].code;
  if (CLOSE_CODES.has(selectedCode) || ARM_CODES.has(selectedCode)) {
    const opener = findOpener(list, selectedIndex, list[selectedIndex].indent);
    const range = opener === -1 ? null : getStructuralCommandRange(list, opener);
    return range && range.end >= selectedIndex ? selectedIndex + 1 : -1;
  }
  // Never fall back to a single-command range for an incomplete control-flow
  // opener or an isolated branch marker: that would splice into an invalid tree.
  if (getOpenedBlock(list, selectedIndex) && !getStructuralCommandRange(list, selectedIndex)) return -1;
  // Insert after the entire balanced subtree, never between its opener and
  // child list. A malformed opener remains non-editable until repaired.
  const range = getStructuralCommandRange(list, selectedIndex) ?? getCommandBlockRange(list, selectedIndex);
  const insertionIndex = range ? range.end + 1 : selectedIndex + 1;
  return endIndex !== -1 ? Math.min(insertionIndex, endIndex) : insertionIndex;
}

export type CommandMoveDirection = "up" | "down";

/** Move only complete sibling statements. Structural openers own their balanced
 * subtree; nested child commands cannot be moved across Else/End boundaries.
 * This preserves RMXP branch and loop control flow without rewriting markers.
 */
function getAdjacentCommandRanges(
  list: EventCommand[],
  index: number,
  direction: CommandMoveDirection,
): { selected: { start: number; end: number }; adjacent: { start: number; end: number } } | null {
  const selected = getEditableCommandRange(list, index);
  if (!selected) return null;
  const depth = list[selected.start].indent;

  if (direction === "down") {
    const start = selected.end + 1;
    if (start >= list.length || list[start].indent !== depth) return null;
    const adjacent = getEditableCommandRange(list, start);
    if (!adjacent || adjacent.start !== start || list[adjacent.start].indent !== depth) return null;
    return { selected, adjacent };
  }

  // Find the preceding statement ending exactly where the selected one starts.
  // A nested child or structural closing marker cannot be treated as a sibling.
  for (let start = selected.start - 1; start >= 0; start--) {
    if (list[start].indent < depth) break;
    if (list[start].indent !== depth) continue;
    const adjacent = getEditableCommandRange(list, start);
    if (adjacent?.start === start && adjacent.end === selected.start - 1) {
      return { selected, adjacent };
    }
  }
  return null;
}

export function canMoveCommandBlock(
  list: EventCommand[],
  index: number,
  direction: CommandMoveDirection,
): boolean {
  return getAdjacentCommandRanges(list, index, direction) !== null;
}

export function moveCommandBlock(
  list: EventCommand[],
  index: number,
  direction: CommandMoveDirection,
): { list: EventCommand[]; selectedIndex: number } | null {
  const ranges = getAdjacentCommandRanges(list, index, direction);
  if (!ranges) return null;
  const { selected, adjacent } = ranges;
  const selectedCommands = list.slice(selected.start, selected.end + 1);
  const adjacentCommands = list.slice(adjacent.start, adjacent.end + 1);

  if (direction === "up") {
    return {
      list: [
        ...list.slice(0, adjacent.start),
        ...selectedCommands,
        ...adjacentCommands,
        ...list.slice(selected.end + 1),
      ],
      selectedIndex: adjacent.start,
    };
  }

  return {
    list: [
      ...list.slice(0, selected.start),
      ...adjacentCommands,
      ...selectedCommands,
      ...list.slice(adjacent.end + 1),
    ],
    selectedIndex: selected.start + adjacentCommands.length,
  };
}

export function cloneCommandBlock(list: EventCommand[], index: number): EventCommand[] {
  const range = getEditableCommandRange(list, index);
  if (!range) return [];
  return list.slice(range.start, range.end + 1).map((command) => {
    const copy = { ...command, parameters: structuredClone(command.parameters) };
    delete copy.source_index;
    return copy;
  });
}

/** Get default parameters for a new command on an event page */
export function getDefaultParams(code: number): unknown[] {
  if (code === 101) return ["", 0, 0, 2];
  return getDefaultCommandParams(code);
}

export function getCommandIcon(code: number): string {
  if (code === 0) return "";
  if (code === 108 || code === 408) return "//";
  if (code === 101 || code === 401) return "T";
  if (code === 102) return "?";
  if (code === 111 || code === 411 || code === 412) return "◇";
  if (code === 112 || code === 413) return "↻";
  if (code === 113 || code === 115) return "⏹";
  if (code === 121 || code === 122 || code === 123) return "=";
  if (code >= 201 && code <= 210) return "▶";
  if (code >= 221 && code <= 236) return "◐";
  if (code >= 241 && code <= 251) return "♪";
  if (code === 355 || code === 655) return "{}";
  if (code >= 301 && code <= 340) return "⚔";
  return "•";
}

/** Paste a copied visual block at the destination indentation without sharing
 * mutable parameter objects or stale source Marshal indices with its origin.
 * Preserve relative indentation inside the copied block.
 */
export function prepareCommandBlockPaste(block: EventCommand[], destinationIndent: number): EventCommand[] {
  if (!block.length || !Number.isInteger(destinationIndent) || destinationIndent < 0) return [];
  const baseIndent = block[0].indent;
  if (!Number.isInteger(baseIndent) || baseIndent < 0) return [];
  if (block.some((cmd) => !Number.isInteger(cmd.indent) || cmd.indent < baseIndent)) return [];
  // A clipboard must represent exactly one complete RMXP statement. Never
  // reintroduce orphan continuations, child terminators or partial control-flow
  // trees through paste, even if a caller supplies a malformed clipboard.
  if (isOwnedCommand(block[0].code)) return [];
  const range = getEditableCommandRange(block, 0);
  if (!range || range.start !== 0 || range.end !== block.length - 1) return [];
  return block.map((cmd) => {
    const copy = { ...cmd, indent: destinationIndent + cmd.indent - baseIndent, parameters: structuredClone(cmd.parameters) };
    delete copy.source_index;
    return copy;
  });
}

/** Cut an entire RMXP visual block, never an isolated continuation or terminator.
 * Returns null without mutating the list for invalid indices.
 */
export function cutCommandBlock(
  list: EventCommand[], index: number,
): { list: EventCommand[]; clipboard: EventCommand[]; selectedIndex: number } | null {
  const range = getEditableCommandRange(list, index);
  if (!range) return null;
  const clipboard = cloneCommandBlock(list, range.start);
  if (!clipboard.length) return null;
  return {
    list: [...list.slice(0, range.start), ...list.slice(range.end + 1)],
    clipboard,
    selectedIndex: Math.max(0, range.start - 1),
  };
}

/** Construct a fresh command for an event page. Command picker definitions are
 * shared across editor instances; never hand their parameter objects directly
 * to a mutable event list. RMXP continuation commands are owned by parents.
 */
export function createEventCommand(
  code: number, indent: number, defaultParams?: unknown[],
): EventCommand | null {
  if (!Number.isInteger(code) || code <= 0 || !Number.isInteger(indent) || indent < 0) return null;
  if (isOwnedCommand(code)) return null;
  return {
    code,
    indent,
    parameters: structuredClone(defaultParams ?? getDefaultParams(code)),
  };
}

/** Insertion at the final page terminator always uses top-level indentation.
 * Selecting a nested code-zero marker inserts before that marker at its depth.
 */
export function getCommandInsertionIndent(list: EventCommand[], selectedIndex: number): number {
  const index = getCommandInsertionIndex(list, selectedIndex);
  const last = list.length - 1;
  if (index === last && list[last]?.code === 0 && list[last].indent === 0) return 0;
  if (!Number.isInteger(selectedIndex) || selectedIndex < 0 || selectedIndex >= list.length) return 0;
  // Selecting Else or When inserts inside that branch, one level deeper.
  return list[selectedIndex].indent + (ARM_CODES.has(list[selectedIndex].code) ? 1 : 0);
}

/** RMXP branch/loop markers are structural, not independent visual commands.
 * Reject edits that would leave orphaned Else/End/Repeat or branch bodies.
 * A future tree-aware editor can replace this guard with whole-structure edits.
 */
export const STRUCTURAL_EVENT_CODES: ReadonlySet<number> = new Set([0, 111, 112, ...ARM_CODES, ...CLOSE_CODES]);

/** Commands that only exist as part of another one and never stand alone. */
function isOwnedCommand(code: number): boolean {
  return code === 0 || ARM_CODES.has(code) || CLOSE_CODES.has(code)
    || Object.values(PARENT_CONT).includes(code) || Object.values(ROW_CONTINUATIONS).includes(code);
}

export function deleteEditableCommandBlock(
  list: EventCommand[], index: number,
): { list: EventCommand[]; selectedIndex: number } | null {
  const range = getEditableCommandRange(list, index);
  if (!range) return null;
  return {
    list: [...list.slice(0, range.start), ...list.slice(range.end + 1)],
    selectedIndex: Math.max(0, range.start - 1),
  };
}

/** Construct a command with every branch it needs, so markers such as Else,
 * When or Repeat are never offered or created on their own.
 */
export function createEventCommandInsertion(
  code: number, indent: number, defaultParams?: unknown[],
): EventCommand[] {
  const parent = createEventCommand(code, indent, defaultParams);
  if (!parent) return [];
  const block = BRANCH_BLOCKS.get(code);
  if (!block) return [parent];
  if (block.startsWithArm) return syncBranchArms([parent], 0);
  return [parent, { code: 0, indent: indent + 1, parameters: [] }, { code: block.close, indent, parameters: [] }];
}

/** Branch markers that the settings of a choice or battle command call for. */
function getWantedArms(command: EventCommand): EventCommand[] {
  const { code, indent, parameters } = command;
  const arm = (armCode: number, armParameters: unknown[] = []) =>
    ({ code: armCode, indent, parameters: armParameters });
  if (code === 102) {
    const choices = Array.isArray(parameters[0]) ? parameters[0] : [];
    const arms = choices.map((text, index) => arm(402, [index, String(text ?? "")]));
    // Cancel type 5 runs its own "When Cancel" branch.
    return parameters[1] === 5 ? [...arms, arm(403)] : arms;
  }
  const canEscape = Boolean(parameters[1]);
  const canLose = Boolean(parameters[2]);
  if (!canEscape && !canLose) return [];
  return [arm(601), ...(canEscape ? [arm(602)] : []), ...(canLose ? [arm(603)] : [])];
}

/**
 * Make the branches under Show Choices or Battle Processing match its settings
 * after an edit: renames, adds and removes them. A branch that still holds
 * commands is never removed, and a malformed block is left exactly as it is.
 * A command saved without any branches gets a complete set.
 */
export function syncBranchArms(list: EventCommand[], index: number): EventCommand[] {
  const opener = list[index];
  const block = BRANCH_BLOCKS.get(opener?.code);
  if (!block?.startsWithArm) return list;
  const range = getStructuralCommandRange(list, index);
  if (!range && getOpenedBlock(list, index)) return list;

  const existing: { marker: EventCommand; body: EventCommand[] }[] = [];
  for (let i = index + 1; range && i < range.end; i++) {
    if (list[i].indent === opener.indent) existing.push({ marker: list[i], body: [] });
    else existing[existing.length - 1].body.push(list[i]);
  }
  const key = (marker: EventCommand) => marker.code === 402 ? `402:${marker.parameters[0]}` : String(marker.code);
  const hasCommands = (arm: { body: EventCommand[] }) => arm.body.length > 1;

  // Clearing the last choice removes it, unless its branch is in use.
  let command = opener;
  if (opener.code === 102 && Array.isArray(opener.parameters[0])) {
    const choices = Array.from(opener.parameters[0], (text) => text ?? "");
    while (choices.length > 1 && choices[choices.length - 1] === ""
      && !existing.some((arm) => key(arm.marker) === `402:${choices.length - 1}` && hasCommands(arm))) choices.pop();
    command = { ...opener, parameters: [choices, ...opener.parameters.slice(1)] };
  }

  const arms = getWantedArms(command).map((marker) => {
    const kept = existing.find((arm) => key(arm.marker) === key(marker));
    return kept
      ? { marker: { ...kept.marker, parameters: marker.parameters }, body: kept.body }
      : { marker, body: [{ code: 0, indent: opener.indent + 1, parameters: [] }] };
  });
  const wanted = new Set(arms.map((arm) => key(arm.marker)));
  arms.push(...existing.filter((arm) => !wanted.has(key(arm.marker)) && hasCommands(arm)));
  const order = (marker: EventCommand) => marker.code * 100 + (marker.code === 402 ? Number(marker.parameters[0]) : 0);
  arms.sort((a, b) => order(a.marker) - order(b.marker));

  const close = range ? list[range.end] : { code: block.close, indent: opener.indent, parameters: [] };
  return [
    ...list.slice(0, index),
    command,
    ...(arms.length ? [...arms.flatMap((arm) => [arm.marker, ...arm.body]), close] : []),
    ...list.slice((range?.end ?? index) + 1),
  ];
}
