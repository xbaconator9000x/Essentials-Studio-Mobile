import { expect, it } from "vitest";
import { idFromName, renameNew } from "../src/services/newRecord";

it("makes an ID the game accepts, that nothing else has", () => {
  expect(idFromName("Mud Bomb", [])).toBe("MUDBOMB");
  expect(idFromName("Poké Toy", ["POKETOY"])).toBe("POKETOY2");
  expect(idFromName("10,000 Volts", [])).toBe("_10000VOLTS");
  expect(idFromName("火", [])).toBe("NEW");
});

it("keeps the ID with the name until it is saved or typed by hand", () => {
  const item = { id: "NEWITEM", name: "New Item", namePlural: "New Items" };
  expect(renameNew(item, "Old Key", ["NEWITEM"], false)).toEqual({ id: "OLDKEY", name: "Old Key", namePlural: "Old Keys" });
  expect(renameNew(item, "Old Key", ["NEWITEM"], true)).toEqual({ name: "Old Key" });
  expect(renameNew({ ...item, id: "MINE" }, "Old Key", [], false).id).toBeUndefined();
  expect(renameNew(item, "", ["NEWITEM"], false).id).toBeUndefined();
});
