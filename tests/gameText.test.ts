import { describe, expect, it } from "vitest";
import type { EventCommand, RpgEvent } from "../src/types";
import type { ProjectScan } from "../src/services/projectScan";
import { readCsv, writeCsv } from "../src/services/gameText/csv";
import { cannotUse, carryEdits, changeData, changeEvent, changeTexts, codeChanges, codesIn, gatherTexts, replaceIn, textsIn, type TextEntry } from "../src/services/gameText/texts";
import { readTranslation, writeTranslation } from "../src/services/gameText/translation";

const c = (code: number, parameters: unknown[] = [], indent = 0): EventCommand => ({ code, indent, parameters });
const list = [
  c(101, ["Hello, \\PN! It has been such a long"]), c(401, ["time since we met."]),
  c(102, [["Yes", "No"], 2]), c(402, [0, "Yes"]), c(101, ["Good."], 1), c(0, [], 1), c(402, [1, "No"]), c(0, [], 1), c(404),
  c(111, [12, 'pbConfirmMessage(_INTL("Say \\"hi\\" to \\\\PN?"))']), c(0, [], 1), c(412),
  c(355, ['pbMessage(_INTL("One")) if x']), c(655, ['pbMessage(_INTL("{1} two", name)); pbMessage(_INTL("a\\nb"))']), c(0),
];
const event = (id: number, commands: EventCommand[]) => ({ id, name: "Mum", x: 0, y: 0, pages: [{ list: commands }] }) as unknown as RpgEvent;
const scan = (events: RpgEvent[]): Pick<ProjectScan, "maps" | "commonEvents"> =>
  ({ maps: [{ id: 3, name: "Home", width: 1, height: 1, events }], commonEvents: [] });
const items = { filename: "items.txt", text: "\ufeff# Items\r\n[POTION]\r\nName = Potion  # healing\r\nPrice = 200\r\nDescription = Heals a bit, really.\r\n[BALL]\nName=Ball" };

describe("game text", () => {
  it("finds messages, choices and script text as the player reads them", () => {
    expect(textsIn(list).map(({ kind, text }) => [kind, text])).toEqual([
      ["message", "Hello, \\PN! It has been such a long time since we met."], ["choice", "Yes"], ["choice", "No"], ["message", "Good."],
      ["script", 'Say "hi" to \\PN?'], ["script", "One"], ["script", "{1} two"],
    ]);
  });

  it("changes several at once, however long they become, and touches nothing else", () => {
    const words = ["Salut \\PN. ".repeat(12).trim(), "Oui", "Non", "Bien.", 'Dis "salut" à \\PN ?', "Un", "#{x} {1} deux"];
    const changed = changeTexts(list, textsIn(list).map((found, index) => ({ found, to: words[index] })));
    expect(textsIn(changed).map(({ text }) => text)).toEqual(words);
    expect(changed.filter(({ code }) => code === 402).map(({ parameters }) => parameters)).toEqual([[0, "Oui"], [1, "Non"]]);
    expect(changed.at(-2)!.parameters[0]).toBe('pbMessage(_INTL("\\#{x} {1} deux", name)); pbMessage(_INTL("a\\nb"))');
    expect(changed.filter(({ code }) => code === 401).every(({ parameters }) => String(parameters[0]).length <= 46)).toBe(true);
    const shape = (all: EventCommand[]) => all.filter(({ code }) => code !== 401).map(({ code, indent }) => [code, indent]);
    expect(shape(changed)).toEqual(shape(list));
  });

  it("refuses to write over words that changed in the meantime", () => {
    const found = textsIn(list)[3];
    expect(() => changeTexts(list.with(4, c(101, ["Bad."], 1)), [{ found, to: "x" }])).toThrow("changed");
  });

  it("changes game data on its own line, keeping comments and line endings", () => {
    const entries = gatherTexts(scan([]), [items]);
    expect(entries.map(({ id, text }) => [id, text])).toEqual([
      ["items.txt/POTION/Name", "Potion"], ["items.txt/POTION/Description", "Heals a bit, really."], ["items.txt/BALL/Name", "Ball"]]);
    const edits = new Map([entries[0], entries[2]].map((entry) => [entry.id, { entry, to: "Éx" }]));
    expect(changeData(items, edits)).toBe(items.text.replace("= Potion", "= Éx").replace("=Ball", "=Éx"));
    expect(cannotUse(entries[0], "A, B")).toContain("comma");
    expect(cannotUse(entries[1], "A, B")).toBeNull();
    expect(cannotUse(entries[1], "No #1")).toContain("#");
  });

  it("does not take a line break and the word after it for a code", () => {
    expect(codesIn("LAPPET TOWN\\nWhere every walk begins.")).toEqual([]);
    expect(codesIn("\\bHi \\PN!\\nBye \\n[2] \\c[1]red\\wtnp[20]\\!")).toEqual(["\\b", "\\pn", "\\n[2]", "\\c[1]", "\\wtnp[20]", "\\!"]);
  });

  it("keeps edits on their own line when lines have moved", () => {
    const entry = (id: string, text: string) => ({ id, text, kind: "message", part: 0, command: 0, place: { type: "common", id: 1, name: "" } }) as TextEntry;
    const before = new Map([entry("a", "One"), entry("b", "Two"), entry("c", "Same")].map((one) => [one.id, one]));
    const fresh = [entry("a", "Two"), entry("b", "Same"), entry("c", "Same")];
    const { edits, lost } = carryEdits(new Map([["a", "Uno"], ["b", "Dos"], ["c", "Igual"]]), before, fresh);
    expect([...edits]).toEqual([["a", "Dos"], ["c", "Igual"]]);
    expect(lost).toBe(1);
  });

  it("notices codes that went missing", () => {
    expect(codeChanges("\\c[1]Hi \\PN\\.<b>x</b>", "\\c[2]Hi \\pn\\.<b>x</b>")).toEqual({ lost: ["\\c[1]"], gained: ["\\c[2]"] });
  });

  it("replaces words with or without case and only whole ones", () => {
    const how = { find: "oak", replace: "$1Élan", matchCase: false, wholeWords: true };
    expect(replaceIn("Oak's soak OAK oaké", how)).toBe("$1Élan's soak $1Élan oaké");
    expect(replaceIn("Oak soak", { ...how, matchCase: true, wholeWords: false })).toBe("Oak s$1Élan");
  });
});

describe("translation files", () => {
  const entries = gatherTexts(scan([event(7, list), event(8, [c(101, ["Same, line"]), c(0)]), event(9, [c(101, ["Same, line"]), c(0)])]), [items]);
  const fill = (text: string, translate: (original: string, id: string) => string) =>
    writeCsv(readCsv(text).map((row, index) => index ? [row[0], row[1], row[2], translate(row[2], row[0])] : row));

  it("round-trips anything a cell can hold", () => {
    const rows = [["a", 'say "x", y'], ["é\nü", " z "], ["\tq", "1;2"]];
    expect(readCsv(writeCsv(rows))).toEqual(rows);
    expect(readCsv("a;b\r\n1;2,5\r\n\r\n")).toEqual([["a", "b"], ["1", "2,5"]]);
    expect(readCsv("a\tb\n1\t2")).toEqual([["a", "b"], ["1", "2"]]);
    expect(() => readCsv('a,b\n"1,2')).toThrow("never closed");
  });

  it("comes back to the right places, and lands in the events", () => {
    const back = readTranslation(fill(writeTranslation(entries, new Map()), (original) => `<${original}>`.replace(/,/g, "")), entries);
    expect(back.edits.size).toBe(entries.length);
    expect(back.unknown).toEqual([]);
    const mine = entries.filter(({ place }) => place.type === "event" && place.eventId === 7).map((entry) => ({ entry, to: back.edits.get(entry.id)! }));
    expect(textsIn(changeEvent(event(7, list), mine).pages[0].list)[3].text).toBe("<Good.>");
  });

  it("follows a line that moved, and gives up on one it cannot tell apart", () => {
    const text = fill(writeTranslation(entries, new Map()), (original) => original.toUpperCase());
    const moved = gatherTexts(scan([event(7, [c(108, ["new"]), ...list]), event(18, [c(101, ["Same, line"]), c(0)]), event(19, [c(101, ["Same, line"]), c(0)])]), [items]);
    const back = readTranslation(text, moved);
    const good = moved.find(({ text: words }) => words === "Good.") as TextEntry;
    expect(back.edits.get(good.id)).toBe("GOOD.");
    expect(back.unknown).toEqual(["Same, line", "Same, line"]);
  });

  it("reports blanks, codes and rows it must refuse", () => {
    const back = readTranslation(fill(writeTranslation(entries, new Map()), (original) =>
      original === "Yes" ? "" : original === "No" ? "No" : original.includes("Hello") ? "Bonjour" : original === "Ball" ? "Balle #1" : `${original}\n!`), entries);
    expect([back.blank, back.same, back.refused.length]).toEqual([1, 1, 1]);
    expect(back.codes).toEqual([{ id: "Map003-7-1-1", lost: ["\\pn"], gained: [] }]);
    expect(() => readTranslation("a,b\n1,2", entries)).toThrow("headings");
  });
});
