import { expect, it, vi } from "vitest";
const files = vi.hoisted(() => ({ script: "" }));
vi.mock("../src/services/tauriApi", () => ({ invoke: async (name: string, args: { script: string }) => { if (name === "write_effects") files.script = args.script; else return files.script; } }));
import { changeEffects, readScript, renameInEffects, writeScript, type Effect } from "../src/services/effects";

const abilities = new Map<string, Effect>([["SEALEGS", { kind: "boosts", type: "WATER", low: false }], ["EMBERHEART", { kind: "boosts", type: "FIRE", low: true }], ["SOAK", { kind: "absorbs", type: "WATER" }], ["HOVER", { kind: "like", id: "LEVITATE" }]]);
const items = new Map<string, Effect>([["BIGPOTION", { kind: "heals", amount: 75 }], ["ODDBALL", { kind: "like", id: "GREATBALL" }]]);

it("writes a line for each that it can read back", () => {
  const text = writeScript({ abilities, items, font: ['My "#1" Font', "Other"] });
  expect(text).toContain("\nStudioEffects.ability_boosts(:EMBERHEART, :FIRE, true)\n");
  expect(text).toContain("\nStudioEffects.item_like(:ODDBALL, :GREATBALL)\n");
  expect(readScript(text.replaceAll("\n", "\r\n"))).toEqual({ abilities, items, font: ['My "#1" Font', "Other"] });
});

it("leaves out one that is not finished, which would stop the game", () => {
  const text = writeScript({ abilities: new Map([["HOVER", { kind: "like", id: "" }]]), items: new Map([["CUP", { kind: "heals", amount: 0 }]]), font: [] });
  expect(text).not.toMatch(/HOVER|CUP/);
});

it("writes nothing for a game that needs none, and follows a new ID", async () => {
  await changeEffects("/p", () => ({ abilities: new Map() }));
  expect(files.script).toBe("");
  await changeEffects("/p", () => ({ abilities, items }));
  await renameInEffects("/p", "type", "WATER", "SEA");
  await renameInEffects("/p", "ability", "LEVITATE", "FLOATS");
  await renameInEffects("/p", "item", "BIGPOTION", "HUGEPOTION");
  await renameInEffects("/p", "move", "WATER", "NO");
  const now = readScript(files.script);
  expect([now.abilities.get("SOAK"), now.abilities.get("HOVER"), [...now.items.keys()]]).toEqual([{ kind: "absorbs", type: "SEA" }, { kind: "like", id: "FLOATS" }, ["HUGEPOTION", "ODDBALL"]]);
});
