import type { PbsIndex } from "../../../../services/pbsIndex";
import { getPickerCommandsByCategory } from "../../../../services/eventCommands";
import { PbsNamePicker } from "../shared";

const NAME_FILES: [label: string, file: string][] = [
  ["Species", "pokemon.txt"], ["Item", "items.txt"], ["Move", "moves.txt"], ["Ability", "abilities.txt"],
];

/** Ready-made Essentials calls and project names to drop into a script. */
export function ScriptInserts({ pbsIndex, onInsert }: { pbsIndex?: PbsIndex; onInsert: (text: string) => void }) {
  const templates = (getPickerCommandsByCategory().get("Pokémon Essentials") ?? [])
    .filter((command) => command.defaultParams?.[0]);
  return (
    <div className="script-inserts">
      <select className="prop-select" aria-label="Insert Essentials script" value=""
        onChange={(e) => onInsert(e.target.value)}>
        <option value="">Insert a script…</option>
        {templates.map((command) => (
          <option key={command.name} value={String(command.defaultParams![0])}>
            {command.name.replace(/^PE: /, "")}
          </option>
        ))}
      </select>
      {NAME_FILES.map(([label, file]) => {
        const names = pbsIndex?.get(file) ?? [];
        return names.length > 0 && (
          <PbsNamePicker key={file} label={label} names={names} prefix=":" onPick={onInsert} />
        );
      })}
    </div>
  );
}
