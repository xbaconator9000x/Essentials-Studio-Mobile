import { getPickerCommands, type CommandDef } from "./eventCommands";

const STORAGE_KEY = "essentials-studio:recent-event-commands";
const MAX_SUGGESTIONS = 12;

/** What most Essentials events are made of, for before there is any history. */
const COMMON = [
  "Show Text", "Show Choices", "Conditional Branch", "Control Self Switch", "Control Switches",
  "Set Move Route", "Wait for Move's Completion", "Transfer Player", "Script", "Play SE", "Wait", "Comment",
];

/** Several Essentials templates share the Script code, so names identify them. */
function readRecent(): string[] {
  try {
    const stored: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "[]");
    return Array.isArray(stored) ? stored.filter((name): name is string => typeof name === "string") : [];
  } catch {
    return [];
  }
}

export function rememberCommand(command: CommandDef): void {
  try {
    const names = [command.name, ...readRecent().filter((name) => name !== command.name)];
    localStorage.setItem(STORAGE_KEY, JSON.stringify(names.slice(0, MAX_SUGGESTIONS)));
  } catch {
    // Without storage the common commands are still offered.
  }
}

/** Latest commands first, topped up with common ones. */
export function getSuggestedCommands(): CommandDef[] {
  const byName = new Map(getPickerCommands().map((command) => [command.name, command]));
  return [...new Set([...readRecent(), ...COMMON])]
    .flatMap((name) => byName.get(name) ?? []).slice(0, MAX_SUGGESTIONS);
}

/** Search names and descriptions, best matches first. */
export function searchCommands(query: string, commands: readonly CommandDef[]): CommandDef[] {
  const text = query.trim().toLocaleLowerCase();
  const words = text.split(/\s+/);
  const rank = (command: CommandDef) => {
    const name = command.name.toLocaleLowerCase().replace(/^pe: /, "");
    if (name === text) return 0;
    if (name.startsWith(text)) return 1;
    if (name.includes(text)) return 2;
    if (words.every((word) => name.includes(word))) return 3;
    const all = `${name} ${command.description.toLocaleLowerCase()}`;
    return words.every((word) => all.includes(word)) ? 4 : 5;
  };
  return commands.map((command, index) => ({ command, index, rank: rank(command) }))
    .filter((match) => match.rank < 5)
    .sort((a, b) => a.rank - b.rank || Number(isUnsupported(a.command)) - Number(isUnsupported(b.command)) || a.index - b.index)
    .map((match) => match.command);
}

/** Commands the Essentials interpreter only answers with a warning. */
const UNSUPPORTED = new Set([
  126, 127, 128, 129, 133, 301, 302, 311, 312, 313, 315, 316, 317, 318, 319, 320, 321, 322,
  331, 332, 333, 334, 335, 336, 337, 338, 339, 340,
]);

export function isUnsupported(command: CommandDef): boolean {
  return UNSUPPORTED.has(command.code);
}
