import { expect, it } from "vitest";
import { namedSwitches, nextSwitch } from "../src/services/gameSwitches";

it("offers switches with names, and puts a new one after the last of them", () => {
  const names = ["", "Gym 1", "", "s:PBDayNight.isNight?", "Starter", "", ""];
  expect(namedSwitches(names).map(({ id }) => id)).toEqual([1, 4]);
  expect(nextSwitch(names)).toBe(5);
  expect(nextSwitch([""])).toBe(1);
});
