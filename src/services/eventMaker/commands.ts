/** Small helpers that write event commands the way RPG Maker XP and Essentials do. */
import type { EventCommand, EventPage, MoveCommand, RpgEvent } from "../../types";

/** Longest line that fits an RPG Maker XP message box, with room for a portrait. */
const LINE = 46;

export const command = (code: number, parameters: unknown[] = [], indent = 0): EventCommand => ({ code, indent, parameters });

/** Words wrapped to the message box. A single word is never cut. */
export function wrap(text: string): string[] {
  const lines: string[] = [];
  for (const word of text.trim().split(/\s+/)) {
    const last = lines[lines.length - 1];
    if (last !== undefined && last.length + 1 + word.length <= LINE) lines[lines.length - 1] = `${last} ${word}`;
    else lines.push(word);
  }
  return lines.filter(Boolean);
}

/** One message box for each line the person typed. */
export function say(text: string, indent = 0): EventCommand[] {
  return text.split(/\r?\n/).flatMap((message) =>
    wrap(message).map((line, index) => command(index ? 401 : 101, [line], indent)));
}

export function script(source: string, indent = 0): EventCommand[] {
  return source.split("\n").map((line, index) => command(index ? 655 : 355, [line], indent));
}

/** Runs `body` when the script answers true. `body` gets the indent to use. */
export function when(source: string, body: (indent: number) => EventCommand[], indent = 0): EventCommand[] {
  return [command(111, [12, source], indent), ...body(indent + 1), command(0, [], indent + 1), command(412, [], indent)];
}

/** Runs one list or the other. `test` is what a Conditional Branch keeps. */
export function either(test: unknown[], yes: (indent: number) => EventCommand[], no: (indent: number) => EventCommand[], indent = 0): EventCommand[] {
  return [
    command(111, test, indent), ...yes(indent + 1), command(0, [], indent + 1),
    command(411, [], indent), ...no(indent + 1), command(0, [], indent + 1),
    command(412, [], indent),
  ];
}

export function ask(yes: (indent: number) => EventCommand[], no: (indent: number) => EventCommand[], indent = 0): EventCommand[] {
  return [
    command(102, [["Yes", "No"], 2], indent),
    command(402, [0, "Yes"], indent), ...yes(indent + 1), command(0, [], indent + 1),
    command(402, [1, "No"], indent), ...no(indent + 1), command(0, [], indent + 1),
    command(404, [], indent),
  ];
}

export const selfSwitch = (name: string, indent = 0) => command(123, [name, 0], indent);

export const turnOn = (id: number, indent = 0) => command(121, [id, id, 0], indent);

/** Adds to a variable. */
export const addTo = (id: number, amount: number, indent = 0) => command(122, [id, id, 1, 0, amount], indent);

export const step = (code: number, ...parameters: unknown[]): MoveCommand => ({ code, parameters });

/** Moves someone and waits until they are done. -1 is the player and 0 is this event. */
export function move(who: number, steps: MoveCommand[], indent = 0): EventCommand[] {
  const route = {
    __class: "RPG::MoveRoute", repeat: false, skippable: true,
    list: [...steps, step(0)].map((one) => ({ __class: "RPG::MoveCommand", ...one })),
  };
  return [
    command(209, [who, route], indent),
    ...route.list.slice(0, -1).map((one) => command(509, [one], indent)),
    command(210, [], indent),
  ];
}

export const tone = (level: number, frames: number, indent = 0) =>
  command(223, [{ __class: "Tone", red: level, green: level, blue: level, gray: 0 }, frames], indent);

export interface PageOptions {
  sprite?: string;
  facing?: number;
  /** 0 pressing the action button, 1 the player walking into it, 2 touching the player. */
  trigger?: number;
  selfSwitch?: string;
  /** The number of a game switch that has to be on. */
  gameSwitch?: number;
  movement?: "still" | "looks" | "wanders";
}

export function page(list: EventCommand[], { sprite = "", facing = 2, trigger = 0, selfSwitch: needs, gameSwitch, movement = "still" }: PageOptions = {}): EventPage {
  const looks = movement === "looks";
  return {
    condition: {
      switch1_valid: gameSwitch !== undefined, switch2_valid: false, variable_valid: false, self_switch_valid: needs !== undefined,
      switch1_id: gameSwitch ?? 1, switch2_id: 1, variable_id: 1, variable_value: 0, self_switch_ch: needs ?? "A",
    },
    graphic: { tile_id: 0, character_name: sprite, character_hue: 0, direction: facing, pattern: 0, opacity: 255, blend_type: 0 },
    move_type: movement === "wanders" ? 1 : looks ? 3 : 0,
    move_speed: 3,
    move_frequency: 3,
    // Turn somewhere at random, then rest, for ever.
    move_route: { repeat: true, skippable: false, list: looks ? [step(24), step(15, 40), step(0)] : [step(0)] },
    walk_anime: true, step_anime: false, direction_fix: false, through: false, always_on_top: false,
    trigger,
    list: [...list, command(0)],
  };
}

export const event = (name: string, pages: EventPage[]): RpgEvent => ({ id: 0, name, x: 0, y: 0, pages });
