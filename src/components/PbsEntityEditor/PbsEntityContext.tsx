import { createContext, useContext } from "react";
import type { RecordKind } from "../../services/pbsReferences";
import type { PbsIndex } from "../../services/pbsIndex";

interface PbsEntityContextType {
  pbsIndex: PbsIndex;
  projectPath: string;
  mapNames: Map<number, string>;
  /** Whether a record is in the files already, rather than new and unsaved. */
  isSaved: (kind: RecordKind, id: string) => boolean;
  /** Change a saved record's ID everywhere it is mentioned. */
  onRename: (kind: RecordKind, id: string) => void;
  /** Choose which Pokémon can learn a move. The record is the one to come back to. */
  onTeach: (move: string, from: { kind: RecordKind; id: string }) => void;
  /** Open the form for a new Pokémon. */
  onNewPokemon: () => void;
  /** Open the form for a new trainer. */
  onNewTrainer: () => void;
}

export const PbsEntityContext = createContext<PbsEntityContextType>({
  pbsIndex: new Map(),
  projectPath: "",
  mapNames: new Map(),
  isSaved: () => false,
  onRename: () => {},
  onTeach: () => {},
  onNewPokemon: () => {},
  onNewTrainer: () => {},
});

export function usePbsEntityContext() {
  return useContext(PbsEntityContext);
}
