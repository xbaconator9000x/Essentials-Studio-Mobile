import { describe, expect, it, vi } from "vitest";
import { animationPath, coloursOf, freshAnimation, parseAnimations, recolourAnimation, scaleParticle, shiftParticle, soundsOf, withSounds, withValue, writeAnimations } from "../src/services/battleAnimation";
import { AnimationPlayer } from "../src/services/battleAnimationPlayer";
import { readEntry, saveAnimations } from "../src/services/battleAnimationFiles";
import { invoke } from "../src/services/tauriApi";

vi.mock("../src/services/tauriApi", () => ({ invoke: vi.fn(async () => null) }));

const TEXT = `\ufeff# See the documentation on the wiki to learn how to edit this file.
#-------------------------------
[Move,EMBER]
Name = Ember
<Spark>
    Graphic = flame
    Focus = UserAndTarget
    FoeInvertX = true
    SetX = 2,0
    SetY = 2,0
    MoveX = 2,10,200,EaseIn
    MoveY = 2,10,-200
    SetColor = 2,F8600080
    SetVisible = 14,false
<Target>
    Focus = Target
    SetX = 12,0
    MoveX = 12,4,8
<SE>
    Play = 0,Fire/Ember,80
    Play = 12,hit
#-------------------------------
[Move,EMBER,1]
Name = Ember again
<Cloud>
    Graphic = smoke
    Focus = Target
    SetX = 0,-16
`;

describe("battle animation files", () => {
  it("come back byte for byte", () => {
    const docs = parseAnimations(TEXT);
    expect(docs.map(({ id, version }) => [id, version])).toEqual([["EMBER", 0], ["EMBER", 1]]);
    expect(writeAnimations(docs)).toBe(TEXT);
    expect(readEntry("a.txt", TEXT.replace(/\n/g, "\r\n")).docs).toHaveLength(2);
  });
  it("are left to the text view when something would be lost", () => {
    expect(readEntry("a.txt", TEXT.replace("    SetY = 2,0", "    # a note\n    SetY = 2,0"))).toMatchObject({ docs: null, problem: expect.stringContaining("notes") });
    expect(readEntry("a.txt", TEXT.replace("    SetX = 12", "  SetX = 12")).docs).toBeNull();
    expect(readEntry("a.txt", "hello").docs).toBeNull();
  });
  it("can have a part moved in time, resized and recoloured", () => {
    const [doc] = parseAnimations(TEXT), [spark] = doc.particles;
    expect(shiftParticle(spark, 3).fields.map(({ value }) => value)).toContain("5,10,200,EaseIn");
    expect(shiftParticle(spark, -9).fields.find(({ key }) => key === "SetX")!.value).toBe("0,0");
    const bigger = scaleParticle(scaleParticle(spark, 2), 0.5);
    expect(bigger.fields.filter(({ key }) => key.startsWith("SetZoom"))).toEqual([{ key: "SetZoomX", value: "2,100" }, { key: "SetZoomY", value: "2,100" }]);
    expect(coloursOf(doc)).toEqual(["F86000"]);
    expect(recolourAnimation(doc, "F86000", "00A0FF").particles[0].fields.find(({ key }) => key === "SetColor")!.value).toBe("2,00A0FF80");
    expect(withValue(spark.fields, "FoeFlip", "true").findIndex(({ key }) => key === "FoeFlip")).toBeLessThan(spark.fields.findIndex(({ key }) => key === "SetX") + 1);
  });
  it("keep their sounds in order", () => {
    const [doc] = parseAnimations(TEXT), sounds = soundsOf(doc);
    expect(withSounds(doc, sounds)).toEqual(doc);
    const next = withSounds(doc, [...sounds, { key: "Play", frame: 5, name: "crackle", volume: 100, pitch: 80 }]);
    expect(next.particles.at(-1)!.fields.map(({ value }) => value)).toEqual(["0,Fire/Ember,80", "5,crackle,100,80", "12,hit"]);
    expect(withSounds(doc, []).particles.some(({ name }) => name === "SE")).toBe(false);
  });
  it("are copied to a file of their own", () => {
    expect(animationPath("Fire", "Hot foot", new Set(["fire/HOT FOOT.txt"]))).toBe("Fire/Hot foot 2.txt");
    expect(freshAnimation(parseAnimations(TEXT)[1], "HOTFOOT", "Hot foot")).toMatchObject({ kind: "Move", id: "HOTFOOT", version: 0 });
  });
  it("are written only where they changed, and never two for one move", async () => {
    const one = readEntry("Fire/Ember.txt", TEXT), two = readEntry("Fire/Other.txt", TEXT.replace(/EMBER/g, "OTHER"));
    const known = new Map([[one.path, one.text], ["Fire/Gone.txt", "x"]]);
    vi.mocked(invoke).mockClear();
    await saveAnimations("p", [one, two], known);
    expect(vi.mocked(invoke).mock.calls.map(([, args]) => [args!.path, args!.text === null])).toEqual([["Fire/Other.txt", false], ["Fire/Gone.txt", true]]);
    await expect(saveAnimations("p", [one, { ...one, path: "Fire/Twin.txt" }], known)).rejects.toThrow("both for EMBER");
  });
});

describe("the player", () => {
  const spark = (foe: boolean, seconds: number) => new AnimationPlayer(parseAnimations(TEXT)[0], foe).at(seconds).find(({ graphic }) => graphic === "flame");
  // The player was compared with the game's own on every animation in v22, with chance held still in both.
  it("goes from the user to the target, whichever side that is", () => {
    expect(spark(false, 0)).toBeUndefined();
    expect(spark(false, 0.1)).toMatchObject({ x: 128, y: 208, colour: "F8600080" });
    expect(spark(false, 0.3501)).toMatchObject({ x: 192, y: 144 });
    expect(spark(false, 0.6)).toMatchObject({ x: 384, y: 80 });
    expect(spark(true, 0.6)).toMatchObject({ x: 128, y: 208 });
    expect(spark(false, 0.7)).toBeUndefined();
  });
  it("spreads what an emitter sends out", () => {
    const [doc] = parseAnimations("[Move,X]\n<Spark>\n    Focus = Target\n    Emitter = NoMovement\n    EmitterRate = 1\n    EmitterSpawnPolarCoordinates = true\n    SetEmitting = 0,true\n    SetEmitting = 1,false\n    SetSpawnR = 0,16\n    SetSpawnROffset = 0,0\n    MoveSpawnROffset = 0,10,64\n    SetVisible = 20,false\n");
    const spark = (seconds: number) => new AnimationPlayer(doc, false).at(seconds).find(({ battler }) => !battler);
    expect(spark(0)).toMatchObject({ x: 400, y: 80 });
    expect(spark(0.6)).toMatchObject({ x: 464, y: 80 });
  });
  it("shows the same moment the same way, going back as well", () => {
    const player = new AnimationPlayer(parseAnimations(TEXT)[0], false), once = player.at(0.35);
    player.at(0.8);
    expect(player.at(0.35)).toEqual(once);
    expect(player.seconds).toBeCloseTo(0.8);
  });
});
