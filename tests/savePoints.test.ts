import { describe, expect, it } from "vitest";
import type { MapInfo } from "../src/types";
import { nameFiles, shortList } from "../src/services/savePoints";

const maps = { 1: { name: "Lappet Town" }, 12: { name: "" } } as unknown as Record<number, MapInfo>;

describe("save point summaries", () => {
  it("names maps and data the way a person would, each once", () => {
    expect(nameFiles(["Data/Scripts/a.rb", "Data/Scripts/b/c.rb", "Data/Map001.rxdata", "Data/Map012.rxdata", "Data/items.dat",
      "Data/moves.dat", "Data/CommonEvents.rxdata", "PBS/items.txt", "Plugins/Bag/a.rb", "Plugins/Bag/meta.txt"], maps)).toEqual(
      ["Lappet Town", "map 12", "scripts", "data the game made from the PBS files", "common events", "items.txt", "the plugin Bag"]);
  });
  it("keeps long lists short", () => {
    expect(shortList(["a"])).toBe("a");
    expect(shortList(["a", "b", "c"])).toBe("a, b and c");
    expect(shortList(["a", "b", "c", "d"], 3)).toBe("a, b and 2 more");
  });
});
