const PBS_NAMES: Record<string, string> = { settings: "Game settings", connections: "Map connections" };

/** Plain names for the editors behind an "N unsaved" count. */
export function describeUnsaved(ids: Iterable<string>, mapName: (id: number) => string): string[] {
  const names = new Set<string>();
  for (const id of ids) {
    const map = /^map-(\d+)$/.exec(id);
    // Project paths can contain dashes, so only trust the two trailing numbers.
    const event = /^event-.*-(\d+)-(\d+)$/.exec(id);
    if (map) names.add(`Tiles in ${mapName(Number(map[1]))}`);
    else if (event) names.add(`Event ${Number(event[2])} in ${mapName(Number(event[1]))}`);
    else if (id === "scripts") names.add("Ruby scripts");
    else if (id.startsWith("workshop:")) names.add("Sprite");
    else if (id.startsWith("db-")) names.add(`${spaced(id.slice(3).replace(/\.rxdata$/i, ""))} database`);
    else if (id.startsWith("pbs-")) {
      const file = id.slice(4).replace(/\.txt$/i, "");
      names.add(PBS_NAMES[file] ?? `PBS ${file.replace(/_/g, " ")}`);
    } else names.add("Other changes");
  }
  return [...names];
}

function spaced(name: string): string {
  return name.replace(/([a-z])([A-Z])/g, "$1 $2");
}
