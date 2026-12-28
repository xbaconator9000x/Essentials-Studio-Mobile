import { describe, expect, it } from "vitest";
import { mergePbsText, parsePbsText } from "../src/services/pbsText";
import { nextRegionId, placeAt, readTownMap, squareAt, townGrid, writeTownMap, type TownRegion } from "../src/services/townMap";

const OLD = `# Notes stay
#-------------------------------
[0]
Name = Essen
Filename = mapRegion0.png
Point = 13,12,Lappet Town,Oak's Lab,2,8,8
Point = 13,11,Route 1
Point = 14,10,"Cedolan, North",,7,47,11
Point = 18,17,Berth Island,,,,,51
`;
const NEW = `#-------------------------------
[0]
Name = Essen
Filename = mapRegion0
PointSize = 16,16
Size = 30,20
Point = 13,12,Lappet Town
    Image = image_lappet_town
    Description = \\PN's house\\nOak's lab
    FlySpot = 2,8,8
    MyOwn = kept
Point = 13,11,Route 1
Point = 14,10,Cedolan City
    FlySpot = 7,47,11
    HideFlyIcon = true
`;
const edit = (text: string, change: (regions: TownRegion[]) => void) => {
  const reread = () => readTownMap(parsePbsText(text).sections), after = reread();
  change(after);
  return mergePbsText(text, writeTownMap(reread()), writeTownMap(after), { groupKey: "Point" }).text;
};

describe("the town map", () => {
  it("reads both layouts to the same thing", () => {
    const [old] = readTownMap(parsePbsText(OLD).sections), [now] = readTownMap(parsePbsText(NEW).sections);
    expect(old.places[0]).toMatchObject({ x: 13, y: 12, name: "Lappet Town", description: "Oak's Lab", fly: [2, 8, 8] });
    expect(old.places[2]).toMatchObject({ name: "Cedolan, North", fly: [7, 47, 11], description: undefined });
    expect(old.places[3]).toMatchObject({ switchId: 51, fly: undefined });
    expect(now.places[0]).toMatchObject({ image: "image_lappet_town", fly: [2, 8, 8] });
    expect(now.places[2].hideFlyIcon).toBe(true);
  });
  it("leaves a file alone when nothing changed", () => {
    expect(edit(OLD, () => {})).toBe(OLD);
    expect(edit(NEW, () => {})).toBe(NEW);
  });
  it("changes only the lines behind an edit", () => {
    expect(edit(OLD, ([{ places }]) => { places[2].fly = [7, 1, 2]; })).toBe(OLD.replace("7,47,11", "7,1,2"));
    expect(edit(OLD, ([{ places }]) => { places[3].switchId = undefined; })).toBe(OLD.replace(",,,,,51", ""));
    expect(edit(NEW, ([{ places }]) => { places[0].fly = [2, 9, 9]; places[1].description = "A long road"; }))
      .toBe(NEW.replace("2,8,8", "2,9,9").replace("Route 1\n", "Route 1\n    Description = A long road\n"));
    expect(edit(NEW, ([{ places }]) => { places.push({ x: 1, y: 2, name: "Bluff" }); })).toBe(`${NEW}Point = 1,2,Bluff\n`);
    expect(edit(NEW, ([{ places }]) => { places.splice(1, 1); })).toBe(NEW.replace("Point = 13,11,Route 1\n", ""));
  });
  it("finds squares inside the border", () => {
    const grid = townGrid({ pointSize: [8, 12], margins: [10, 4], size: [5, 5] });
    expect(squareAt(grid, 10, 4)).toEqual([0, 0]);
    expect(squareAt(grid, 9, 4)).toBeNull();
    expect(squareAt(grid, 49, 63)).toEqual([4, 4]);
    expect(squareAt(grid, 50, 63)).toBeNull();
    const [region] = readTownMap(parsePbsText(NEW).sections);
    expect(placeAt(region, [13, 11])).toBe(1);
    expect(nextRegionId([region])).toBe("1");
    expect(nextRegionId([])).toBe("0");
  });
});
