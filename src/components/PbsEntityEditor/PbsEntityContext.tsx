import { createContext, useContext } from "react";
import type { RecordKind } from "../../services/pbsReferences";
import type { PbsIndex } from "../../services/pbsIndex";

interface PbsEntityContextType {
  pbsIndex: PbsIndex;
  projectPath: string;
  mapNames: Map<number, string>;
  /** Change a saved record's ID everywhere it is mentioned. */
  onRename: (kind: RecordKind, id: string) => void;
  /** Open the form for a new Pokémon. */
  onNewPokemon: () => void;
  /** Open the form for a new trainer. */
  onNewTrainer: () => void;
}

export const PbsEntityContext = createContext<PbsEntityContextType>({
  pbsIndex: new Map(),
  projectPath: "",
  mapNames: new Map(),
  onRename: () => {},
  onNewPokemon: () => {},
  onNewTrainer: () => {},
});

export function usePbsEntityContext() {
  return useContext(PbsEntityContext);
}
