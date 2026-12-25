import { describe, expect, it } from "vitest";
import { compareVersions, essentialsVersion, madeFor, pluginProblems, readMeta } from "../src/services/plugins";

const plugin = (text: string) => readMeta(text.replace(/; /g, "\n"));

describe("plugins", () => {
  it("reads meta.txt as the game does", () => {
    expect(readMeta("# A comment\r\nName       = Fancy Bag  # shown in game\r\nVersion = 1.2\r\nEssentials = 20.1, 21\r\nRequires = Utils\r\nRequires = Core,1.1\r\nExact = Scenes,2\r\nOptional = Windows\r\nConflicts = Old Bag, Bag 2\r\nWebsite = https://example.com/a?b=1\r\nCredits = A, B\r\nnonsense"))
      .toEqual({
        name: "Fancy Bag", version: "1.2", essentials: ["20.1", "21"], link: "https://example.com/a?b=1", credits: ["A", "B"],
        needs: [{ name: "Utils", version: undefined, kind: "least" }, { name: "Core", version: "1.1", kind: "least" }, { name: "Scenes", version: "2", kind: "exact" }],
        conflicts: ["Old Bag", "Bag 2"],
      });
  });

  it("compares versions part by part", () => {
    const sign = (a: string, b: string) => Math.sign(compareVersions(a, b));
    expect([sign("1.10", "1.9"), sign("1.2", "1.2"), sign("1.2", "1.2.1"), sign("1.2b", "1.2a"), sign("2", "1.9.9"), sign("0.9", "1")]).toEqual([1, 0, -1, 1, 1, -1]);
  });

  it("finds what would stop the game from starting", () => {
    const problems = pluginProblems([
      plugin("Name = A; Version = 1; Requires = Missing,2; Requires = B,1.5; Optional = Nowhere,1"),
      plugin("Name = B; Version = 1.4; Conflicts = A"),
      plugin("Name = C; Version = 1; Requires = D"), plugin("Name = D; Version = 1; Requires = C"),
      plugin("Name = E; Version = 1; Exact = B,1.3"), plugin("Name = F; Version = 1; Requires = B,1.4"),
    ]);
    expect(Object.fromEntries(problems)).toEqual({
      A: ["Needs Missing 2 or later.", "Needs B 1.5 or later, and you have 1.4."],
      B: ["Does not work together with A."],
      C: ["Needs a plugin that needs this one back."], D: ["Needs a plugin that needs this one back."],
      E: ["Needs B 1.3, and you have 1.4."],
    });
  });

  it("knows which Essentials a plugin is for", () => {
    expect(essentialsVersion(["x", 'module Essentials\n  VERSION = "21.1"\nend'])).toBe("21.1");
    expect(essentialsVersion(["VERSION = 1"])).toBeNull();
    expect([madeFor(plugin("Essentials = 21"), "21.1"), madeFor(plugin("Essentials = 20.1,2"), "21.1"), madeFor(plugin("Name = x"), "21.1")]).toEqual([true, false, true]);
  });
});
