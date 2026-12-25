import { describe, expect, it } from "vitest";
import { NeedsPlayer, plainText, readCondition, runStatement, splitScript, UnknownScript, type ScriptHost } from "../src/services/walkTest/script";

function host() {
  const state = { switches: new Map<number, boolean>([[3, true]]), variables: new Map<number, unknown>([[2, 7], [4, "abc"]]), self: new Set<string>(), money: 500 };
  const api: ScriptHost = {
    mapId: 5, eventId: 9,
    getSwitch: (id) => state.switches.get(id) ?? false, setSwitch: (id, v) => { state.switches.set(id, v); },
    getVariable: (id) => state.variables.get(id) ?? 0, setVariable: (id, v) => { state.variables.set(id, v); },
    getSelfSwitch: (m, e, n) => state.self.has(`${m}/${e}/${n}`), setSelfSwitch: (m, e, n, v) => { if (v) state.self.add(`${m}/${e}/${n}`); else state.self.delete(`${m}/${e}/${n}`); },
    getTempSwitch: () => false, setTempSwitch: () => {}, noticePlayer: () => {},
    character: () => ({ x: 3, y: 4, direction: 8, turn: () => {}, erase: () => {} }),
    money: (change = 0) => (state.money += change), text: (raw) => plainText(raw, (id) => state.variables.get(id)),
  };
  return { api, state };
}

describe("event scripts", () => {
  it("works out conditions", () => {
    const { api } = host();
    for (const [source, expected] of [
      ["$game_switches[3]", true], ["!$game_switches[3]", false], ["$game_switches[3] && $game_variables[2] >= 7", true],
      ["$game_variables[2]==7", true], ["$game_variables[2]!=7", false], ["$game_variables[2] % 2 == 0 || false", false],
      ["$game_variables[4] == \"abc\"", true], ["$game_player.direction == 8 and not false", true], ["$game_map.map_id == 5", true],
      ["$player.money>=1_000", false], ["get_self.x + 1 == 4", true], ["(1 + 2) * 3 == 9 ? true : false", true], ["tsOff?(\"A\")", true], ["nil", false],
    ] as const) expect([source, readCondition(source, api)]).toEqual([source, expected]);
  });

  it("changes switches, variables and self switches", () => {
    const { api, state } = host();
    for (const line of splitScript("$game_switches[8] = true; $game_variables[2] += 3\npbSetSelfSwitch(12, \"B\", true)\n$game_self_switches[[1, 2, \"A\"]] = true\n$player.money -= 100")) runStatement(line, api);
    expect([state.switches.get(8), state.variables.get(2), [...state.self], state.money]).toEqual([true, 10, ["5/12/B", "1/2/A"], 400]);
  });

  it("stops for the player, then carries on with the answer", () => {
    const { api } = host();
    const ask = (source: string) => { try { readCondition(source, api); } catch (cause) { return (cause as NeedsPlayer).question; } };
    expect(ask("pbConfirmMessage(_INTL(\"Take {1}?\", 5))")).toEqual({ kind: "choice", text: "Take 5?", options: ["Yes", "No"] });
    expect(ask("pbReceiveItem(:GREAT_BALL, 3)")).toEqual({ kind: "message", text: "Got 3 × Great Ball." });
    expect(ask("WildBattle.start(:PIDGEY, 5)")).toMatchObject({ text: "Wild battle: Pidgey, level 5", options: ["Win", "Lose"] });
    expect(readCondition("!pbConfirmMessage(\"Go?\")", api, [1])).toBe(true);
  });

  it("refuses what it does not know instead of guessing", () => {
    const { api } = host();
    for (const source of ["system(\"rm -rf /\")", "foo", "$game_party.size > 3", "\"#{x}\"", "if true\n 1\nend", "File.read(\"x\")", "1 +", "$x"]) {
      expect(() => readCondition(source, api), source).toThrow(UnknownScript);
    }
  });

  it("shows messages as the player reads them", () => {
    expect(plainText("\\bHi \\PN! \\c[2]You have \\v[2]\\c[0] left.\\wt[20]\\nBye\\^", () => 7)).toBe("Hi Player! You have 7 left.\nBye");
  });
});
