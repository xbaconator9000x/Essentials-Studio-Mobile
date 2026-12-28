import { useEffect, useState } from "react";
import { loadBattleData, type BattleData } from "../../services/team";

/** Everything a team is made from. Null until it has loaded. */
export function useBattleData(projectPath: string): BattleData | null {
  const [data, setData] = useState<BattleData | null>(null);
  useEffect(() => {
    let current = true;
    loadBattleData(projectPath).then((found) => { if (current) setData(found); }, () => {});
    return () => { current = false; };
  }, [projectPath]);
  return data;
}
