import { createContext, useContext } from "react";
import type { MapInfo } from "../../types";

/** What the command editors may refer to by name. All of it is optional. */
export interface CommandEditingContext {
  projectPath: string | null;
  mapId: number | null;
  mapInfos?: Record<number, MapInfo>;
  mapEvents?: readonly { id: number; name: string }[];
  switchNames?: string[];
  variableNames?: string[];
  commonEventNames?: string[];
}

export const CommandEditingContext = createContext<CommandEditingContext>({ projectPath: null, mapId: null });

export function useCommandEditing(): CommandEditingContext {
  return useContext(CommandEditingContext);
}
