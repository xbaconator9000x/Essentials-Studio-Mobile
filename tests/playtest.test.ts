// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { errorTarget, playerFor, playtestStart, readGameErrors, rememberedSetup, rememberSetup } from "../src/services/playtest";

// Written by the helper in a real game: Essentials v21.1 on mkxp-z, with a misspelt script in an event.
const real = readFileSync("tests/fixtures/game-errors.txt", "utf8");

describe("errors from the game", () => {
  it("reads what a real game wrote down", () => {
    const [error, ...others] = readGameErrors(real);
    expect(others).toEqual([]);
    expect(error).toMatchObject({
      mapId: 1, x: 9, y: 7, event: { id: 3, mapId: 1 }, common: false, source: "pbReceiveItm(:POTION)",
      message: "undefined method `pbReceiveItm' for #<Interpreter @event_id: 3>",
    });
    expect(errorTarget(error, (id) => id === 1 ? "Town" : undefined, [])).toMatchObject({ type: "event", mapId: 1, eventId: 3, mapName: "Town" });
    expect(errorTarget(error, () => undefined, [])).toBeNull();
  });

  it("finds the script and line of an error outside events, and puts the newest first", () => {
    const text = `${real}=== 1798289347 2 7 8 NoMethodError\nundefined method \`*' for nil:NilClass\n--- \n[Some plugin] a.rb:33:in \`x'\n061:Game_Map:501:in \`update'\n062:Other:5:in \`y'\n`;
    const [error, older] = readGameErrors(text);
    expect(older.event?.id).toBe(3);
    expect(error).toMatchObject({ message: "undefined method `*' for nil:NilClass", event: null, script: { name: "Game_Map", line: 501 }, mapId: 2 });
    expect(errorTarget(error, () => "Town", [{ id: 9, title: "Game_Map" }])).toEqual({ type: "script", id: 9, title: "Game_Map", line: 501 });
  });

  it("copes with nothing, and with an error cut short", () => {
    expect(readGameErrors("")).toEqual([]);
    expect(readGameErrors("half a line\n=== 5 1 -1 0 IOError\n")[0]).toMatchObject({ message: "IOError", y: 0, x: -1, script: null });
  });
});

describe("setting up a test", () => {
  beforeEach(() => localStorage.clear());
  const setup = { at: { mapId: 3, x: 1, y: 2 }, facing: 8 as const, party: [{ species: "PIKACHU", level: 9 }], items: [{ item: "POTION", quantity: 2 }], badges: 1, switches: [4] };

  it("sends the place and what the player has, or nothing for the title screen", () => {
    expect(playtestStart(setup)).toEqual({ mapId: 3, x: 1, y: 2, facing: 8, party: [["PIKACHU", 9]], items: [["POTION", 2]], badges: 1, switches: [4] });
    expect(playtestStart({ ...setup, at: null })).toBeNull();
  });

  it("remembers the last choices for each project", () => {
    rememberSetup("/a", setup);
    expect(rememberedSetup("/a")).toEqual(setup);
    expect(rememberedSetup("/b").at).toBeNull();
    localStorage.setItem("essentials-studio:playtest", "{broken");
    expect(rememberedSetup("/a").party).toEqual([]);
  });

  it("knows what can play the game here", () => {
    expect(playerFor({ folder: "", bytes: 0, engine: true })).toBe("engine");
    expect(playerFor({ folder: "", bytes: 0, engine: false })).toBe("zip");
    vi.spyOn(navigator, "userAgent", "get").mockReturnValue("Linux; Android 15");
    expect(playerFor(null)).toBe("joiplay");
  });
});
