/**
 * Complete events for the things nearly every map needs. Each follows what
 * Pokémon Essentials' own maps and compiler write, so the game treats them as
 * its own, and they stay ordinary events that can be edited afterwards.
 */
import type { EventCommand, RpgEvent } from "../../types";
import { addTo, ask, command, either, event, move, page, say, script, selfSwitch, step, tone, turnOn, when, type PageOptions } from "./commands";

export interface Place { mapId: number; x: number; y: number }

/** What the open project offers. */
export interface MakerProject {
  /** Essentials v19 and earlier start battles and heal in another way. */
  oldScripts: boolean;
  characters: readonly string[];
  sounds: readonly string[];
}

export type Movement = NonNullable<PageOptions["movement"]>;

export type MakerPlan =
  | { kind: "person"; sprite: string; facing: number; movement: Movement; text: string; item: string; quantity: number; after: string }
  | { kind: "trainer"; sprite: string; facing: number; trainer: string; sight: number; before: string; after: string }
  | { kind: "door"; sprite: string; to: Place }
  | { kind: "stairs"; to: Place; facing: number }
  /** `counts` is a variable that goes up by one when it is picked up, or 0. */
  | { kind: "item"; item: string; quantity: number; hidden: boolean; counts: number }
  | { kind: "sign"; text: string }
  | { kind: "shop"; sprite: string; facing: number; items: readonly string[] }
  | { kind: "nurse"; sprite: string; facing: number }
  | { kind: "pokemon"; sprite: string; facing: number; species: string; level: number; text: string }
  | { kind: "gift"; sprite: string; facing: number; species: string; level: number; text: string; after: string }
  /** `taken` is the switch every starter on the table shares. */
  | { kind: "starter"; sprite: string; species: string; level: number; text: string; taken: number; after: string }
  | { kind: "leader"; sprite: string; facing: number; trainer: string; before: string; won: string; badge: number; badgeName: string; item: string; beaten: number; after: string }
  | { kind: "guard"; sprite: string; facing: number; text: string; needs: "switch" | "badges"; until: number; badges: number; thanks: string }
  /** Someone stands at `stands`, and the event itself is what sets them off. */
  | { kind: "scene"; sprite: string; facing: number; stands: Place; starts: "step" | "open"; wide: number; tall: number; comes: boolean; text: string;
      trainer: string; won: string; item: string; then: "stays" | "leaves"; after: string; done: number }
  | { kind: "pc" }
  | { kind: "berry" }
  | { kind: "tree"; sprite: string }
  | { kind: "rock"; sprite: string }
  | { kind: "boulder"; sprite: string };

export type MakerKind = MakerPlan["kind"];

export const quote = (text: string) => `"${text.replace(/["\\#]/g, (char) => `\\${char}`)}"`;

/** `CAMPER,Liam,1` in trainers.txt as the game's scripts name it. */
export function trainerCall(header: string): { type: string; call: string } {
  const [type = "", name = "", version = ""] = header.split(",").map((part) => part.trim());
  return { type, call: [`:${type}`, quote(name), ...(Number(version) > 0 ? [version] : [])].join(", ") };
}
export const trainerType = (header: string) => header.split(",")[0]?.trim() ?? "";

const PLAYER = -1, SELF = 0;
const TURN_DOWN = 16, TURN_LEFT = 17, TURN_RIGHT = 18, TURN_UP = 19, WAIT = 15, UP = 4, THROUGH_ON = 37, THROUGH_OFF = 38, PLAY_SE = 44, STEP_CLOSER = 10, STEP_AWAY = 11, TURN_TO_PLAYER = 25;

const go = (to: Place, facing: number, fade: 0 | 1): EventCommand => command(201, [0, to.mapId, to.x, to.y, facing, fade]);
export const count = (item: string, quantity: number) => quantity > 1 ? `:${item}, ${quantity}` : `:${item}`;
const once = (list: EventCommand[], options: PageOptions, after: EventCommand[] | null) => [
  page(list, options),
  // With nothing left to say or show, the event is gone for good.
  after ? page(after, { ...options, trigger: 0, selfSwitch: "A" }) : page([], { selfSwitch: "A" }),
];

/** A reason the plan cannot be made yet, or null. */
export function whyNot(plan: MakerPlan): string | null {
  switch (plan.kind) {
    case "person": return !plan.text.trim() && !plan.item ? "Write what they say" : null;
    case "trainer": return !plan.trainer ? "Choose the trainer" : !plan.before.trim() ? "Write what they say before the battle" : null;
    case "door": case "stairs": return plan.to.mapId > 0 ? null : "Choose where it leads";
    case "item": return plan.item ? null : "Choose the item";
    case "sign": return plan.text.trim() ? null : "Write what it says";
    case "shop": return plan.items.length ? null : "Add something to sell";
    case "starter": return !plan.species ? "Choose the Pokémon" : !plan.text.trim() ? "Write the question" : plan.taken ? null : "Choose the switch they share";
    case "leader": return !plan.trainer ? "Choose the leader" : !plan.before.trim() ? "Write what they say before the battle" : !plan.badgeName.trim() ? "Name the badge" : null;
    case "guard": return !plan.text.trim() ? "Write what they say" : plan.needs === "switch" && !plan.until ? "Choose the switch that lets the player past" : null;
    case "scene": return !plan.sprite ? "Choose their picture" : !plan.stands.mapId ? "Choose where they stand" : plan.text.trim() ? null : "Write what they say";
    case "pokemon": case "gift": return plan.species ? null : "Choose the Pokémon";
    default: return null;
  }
}

/** A scene needs the number of the person it moves about, once they are on the map, and where it is itself. */
export function makeEvent(plan: MakerPlan, project: MakerProject, actor = 0, at: Place = { mapId: 0, x: 0, y: 0 }): RpgEvent {
  switch (plan.kind) {
    case "person": {
      const options = { sprite: plan.sprite, facing: plan.facing, movement: plan.movement };
      if (!plan.item) return event("Person", [page(say(plan.text), options)]);
      const give = when(`pbReceiveItem(${count(plan.item, plan.quantity)})`, (indent) => [selfSwitch("A", indent)]);
      return event("Person", once([...say(plan.text), ...give], options, say(plan.after.trim() || plan.text)));
    }
    case "trainer": {
      const { type, call } = trainerCall(plan.trainer);
      const options = { sprite: plan.sprite, facing: plan.facing, trigger: plan.sight > 0 ? 2 : 0 };
      const battle = `${project.oldScripts ? "pbTrainerBattle" : "TrainerBattle.start"}(${call})`;
      return event(plan.sight > 0 ? `Trainer(${plan.sight})` : "Trainer", once([
        ...script(`pbTrainerIntro(:${type})`),
        ...script("pbNoticePlayer(get_self)"),
        ...say(plan.before),
        ...when(battle, (indent) => [selfSwitch("A", indent)]),
        ...script("pbTrainerEnd"),
      ], options, say(plan.after.trim() || "...")));
    }
    case "door": {
      const sound = project.sounds.find((name) => name.toLowerCase() === "door enter");
      const swing = (...turns: number[]) => turns.flatMap((turn) => [step(turn), step(WAIT, 2)]);
      return event("Door", [page([
        // A door's picture shows it opening as it turns left, right, then up.
        ...(plan.sprite || sound ? move(SELF, [
          ...(sound ? [step(PLAY_SE, { __class: "RPG::AudioFile", name: sound, volume: 80, pitch: 100 })] : []),
          ...(plan.sprite ? swing(TURN_LEFT, TURN_RIGHT, TURN_UP) : []),
        ]) : []),
        ...move(PLAYER, [step(THROUGH_ON), step(UP), step(THROUGH_OFF)]),
        tone(-255, 6), command(106, [8]),
        ...(plan.sprite ? move(SELF, [step(TURN_DOWN)]) : []),
        go(plan.to, 8, 1),
        tone(0, 6),
      ], { sprite: plan.sprite, trigger: 1 })]);
    }
    case "stairs": return event("Exit", [page([go(plan.to, plan.facing, 0)], { trigger: 1 })]);
    case "item": return event(plan.hidden ? "HiddenItem" : "Item", once(
      when(`pbItemBall(${count(plan.item, plan.quantity)})`, (indent) => [...(plan.counts ? [addTo(plan.counts, 1, indent)] : []), selfSwitch("A", indent)]),
      { sprite: plan.hidden ? "" : findCharacter(project.characters, "ball") }, null));
    case "sign": return event("Sign", [page(say(plan.text))]);
    case "shop": return event("Shop", [page(
      script(["pbPokemonMart([", ...plan.items.map((item, index) => `  :${item}${index < plan.items.length - 1 ? "," : ""}`), "])"].join("\n")),
      { sprite: plan.sprite, facing: plan.facing })]);
    case "nurse": return event("Nurse", [page([
      ...say("Hello, and welcome to the Pokémon Center.\nWe restore your tired Pokémon to full health.\nWould you like to rest your Pokémon?"),
      ...ask((indent) => [
        ...say("OK, I'll take your Pokémon for a few seconds.", indent),
        ...script(project.oldScripts ? "$Trainer.heal_party" : "$player.heal_party", indent),
        ...script("pbSetPokemonCenter", indent),
        ...say("Thank you for waiting.\nWe've restored your Pokémon to full health.", indent),
      ], () => []),
      ...say("We hope to see you again!"),
    ], { sprite: plan.sprite, facing: plan.facing })]);
    case "pokemon": return event("Pokemon", once([
      ...say(plan.text),
      ...when(`${project.oldScripts ? "pbWildBattle" : "WildBattle.start"}(:${plan.species}, ${plan.level})`, (indent) => [selfSwitch("A", indent)]),
    ], { sprite: plan.sprite, facing: plan.facing }, null));
    case "gift": return event("Gift", once([
      ...say(plan.text),
      ...ask((indent) => when(`pbAddPokemon(:${plan.species}, ${plan.level})`, (inner) => [selfSwitch("A", inner)], indent), () => []),
    ], { sprite: plan.sprite, facing: plan.facing }, plan.after.trim() ? say(plan.after) : null));
    case "starter": {
      const look = { sprite: plan.sprite };
      return event("Starter", [
        page([
          ...script(`GameData::Species.play_cry(:${plan.species})`),
          ...say(plan.text),
          ...ask((indent) => when(`pbAddPokemon(:${plan.species}, ${plan.level})`, (inner) => [turnOn(plan.taken, inner), selfSwitch("A", inner)], indent), () => []),
        ], look),
        // One has been taken, so the others stay where they are.
        page(say(plan.after), { ...look, gameSwitch: plan.taken }),
        page([], { selfSwitch: "A" }),
      ]);
    }
    case "leader": {
      const { type, call } = trainerCall(plan.trainer);
      const someone = project.oldScripts ? "$Trainer" : "$player";
      const look = { sprite: plan.sprite, facing: plan.facing };
      const later = say(plan.after.trim() || plan.won.trim() || "...");
      return event("Gym Leader", [
        page([
          ...script(`pbTrainerIntro(:${type})`),
          ...say(plan.before),
          ...when(`${project.oldScripts ? "pbTrainerBattle" : "TrainerBattle.start"}(${call})`, (indent) => [
            ...say(plan.won, indent),
            ...script(`${someone}.badges[${plan.badge - 1}] = true`, indent),
            ...say(`\\PN received the ${plan.badgeName.trim()}!`, indent),
            ...(plan.beaten ? [turnOn(plan.beaten, indent)] : []),
            selfSwitch("A", indent),
            // With a full bag, the next page offers it again.
            ...(plan.item ? when(`pbReceiveItem(:${plan.item})`, (inner) => [selfSwitch("B", inner)], indent) : []),
          ]),
          ...script("pbTrainerEnd"),
        ], look),
        page([...(plan.item ? when(`pbReceiveItem(:${plan.item})`, (indent) => [selfSwitch("B", indent)]) : []), ...later], { ...look, selfSwitch: "A" }),
        ...(plan.item ? [page(later, { ...look, selfSwitch: "B" })] : []),
      ]);
    }
    case "guard": {
      const look = { sprite: plan.sprite, facing: plan.facing };
      if (plan.needs === "switch") return event("Guard", [page(say(plan.text), look), page([], { gameSwitch: plan.until })]);
      return event("Guard", [page(either([12, `${project.oldScripts ? "$Trainer" : "$player"}.badge_count >= ${plan.badges}`], (indent) => [
        ...say(plan.thanks, indent),
        { ...tone(-255, 8), indent }, command(106, [10], indent), selfSwitch("A", indent), command(106, [6], indent), { ...tone(0, 8), indent },
      ], (indent) => say(plan.text, indent)), look), page([], { selfSwitch: "A" })]);
    }
    case "scene": {
      const opens = plan.starts === "open";
      const finish = (indent: number) => [
        ...(plan.then === "leaves" ? [
          ...move(actor, Array.from({ length: 5 }, () => step(STEP_AWAY)), indent),
          tone(-255, 6, indent), command(106, [8], indent),
          ...script(`pbSetSelfSwitch(${actor}, "A", true)`, indent), command(106, [4], indent), tone(0, 6, indent),
        ] : script(`pbSetSelfSwitch(${actor}, "A", true)`, indent)),
        ...(plan.done ? [turnOn(plan.done, indent)] : []),
        selfSwitch("A", indent),
      ];
      const give = (indent: number): EventCommand[] => {
        if (!plan.item) return finish(indent);
        const got = `pbReceiveItem(:${plan.item})`;
        // With a full bag it all happens again next time. A scene that starts by itself would never stop, so that one carries on.
        return opens ? [...when(got, () => [], indent), ...finish(indent)] : when(got, finish, indent);
      };
      const { type, call } = trainerCall(plan.trainer);
      const size = plan.wide > 1 || plan.tall > 1 ? ` size(${plan.wide},${plan.tall})` : "";
      return event(`Scene${opens ? "" : size}`, [page([
        ...(plan.trainer ? script(`pbTrainerIntro(:${type})`) : []),
        ...(plan.comes ? script(`pbExclaim(get_character(${actor}))`) : []),
        ...move(actor, [...(plan.comes ? [step(WAIT, 8), ...Array.from({ length: farthest(plan, at) }, () => step(STEP_CLOSER))] : []), step(TURN_TO_PLAYER)]),
        ...script(`pbTurnTowardEvent($game_player, get_character(${actor}))`),
        ...say(plan.text),
        ...(plan.trainer ? [
          ...when(`${project.oldScripts ? "pbTrainerBattle" : "TrainerBattle.start"}(${call})`, (indent) => [...say(plan.won, indent), ...give(indent)]),
          ...script("pbTrainerEnd"),
        ] : give(0)),
      ], { trigger: opens ? 3 : 1 }), page([], { selfSwitch: "A" })]);
    }
    case "pc": return event("PC", [page(script("pbPokeCenterPC"))]);
    case "berry": return event("BerryPlant", [page(script("pbBerryPlant"))]);
    case "tree": return event("CutTree", [page(when("pbCut", (indent) => script("pbSmashThisEvent", indent)), { sprite: plan.sprite })]);
    case "rock": return event("SmashRock", [page(when("pbRockSmash", (indent) =>
      [...script("pbSmashThisEvent", indent), ...script("pbRockSmashRandomEncounter", indent)]), { sprite: plan.sprite })]);
    case "boulder": return event("StrengthBoulder", [page(script("pbPushThisBoulder"), { sprite: plan.sprite, trigger: 1 })]);
  }
}

/** Who a scene is about. They wait, and then they have either gone or have something else to say. */
export function makeActor(plan: Extract<MakerPlan, { kind: "scene" }>): RpgEvent {
  const look = { sprite: plan.sprite, facing: plan.facing };
  return event("Scene person", [page([], look),
    plan.then === "leaves" ? page([], { selfSwitch: "A" }) : page(say(plan.after.trim() || plan.text), { ...look, selfSwitch: "A" })]);
}

/** Enough steps to reach the player from anywhere the scene starts. Ones that are not needed do nothing. */
function farthest({ stands, starts, wide, tall }: Extract<MakerPlan, { kind: "scene" }>, at: Place): number {
  if (starts === "open") return 20;
  const across = Math.max(Math.abs(stands.x - at.x), Math.abs(stands.x - (at.x + wide - 1)));
  const up = Math.max(Math.abs(stands.y - at.y), Math.abs(stands.y - (at.y - tall + 1)));
  return Math.min(60, across + up);
}

/** The event that brings the player back out, to the tile below a door or onto an exit. */
export function makeWayBack(plan: Extract<MakerPlan, { kind: "door" | "stairs" }>, from: Place): RpgEvent {
  const to = plan.kind === "door" ? { ...from, y: from.y + 1 } : from;
  return event("Exit", [page([go(to, plan.kind === "door" ? 2 : opposite(plan.facing), 0)], { trigger: 1 })]);
}
const opposite = (facing: number) => facing ? 10 - facing : 0;

const PICTURES = {
  ball: [/^object ball$/i, /item ?ball/i, /pok[eé] ?ball/i, /ball/i],
  door: [/^doors?[ _]?0*1$/i, /^doors?/i, /door/i],
  tree: [/^object tree/i, /cut ?tree/i, /tree/i],
  rock: [/^object rock/i, /smash/i, /rock/i],
  boulder: [/^object boulder/i, /boulder/i, /strength/i],
  nurse: [/nurse/i, /^npc 16$/i],
  clerk: [/clerk|mart|shop/i, /^npc 1[78]$/i],
  person: [/^npc/i, /^trainer_(?!pokemontrainer)/i, /^trainer/i],
} as const;

/** The project's own picture for something, by the names Essentials games use. */
export function findCharacter(characters: readonly string[], what: keyof typeof PICTURES): string {
  for (const pattern of PICTURES[what]) {
    const found = characters.find((name) => pattern.test(name));
    if (found) return found;
  }
  return "";
}

/** A trainer type's walking picture. */
export function trainerCharacter(characters: readonly string[], type: string): string {
  const wanted = `trainer_${type}`.toLowerCase();
  return characters.find((name) => name.toLowerCase() === wanted) ?? "";
}

/** Whether a Pokémon has a walking picture of its own, in the folders the game uses. */
export const speciesCharacter = (characters: readonly string[], species: string) => {
  const wanted = species.toLowerCase();
  return characters.find((name) => name.toLowerCase().split("/").pop() === wanted) ?? "";
};

/** Essentials v20 brought TrainerBattle and WildBattle. Newer games may keep their scripts outside the project file. */
export function usesOldScripts(sources: Iterable<string>): boolean {
  let old = false;
  for (const source of sources) {
    if (/^\s*(class|module)\s+TrainerBattle\b/m.test(source)) return false;
    old ||= /^\s*def\s+pbTrainerBattle\b/m.test(source);
  }
  return old;
}
