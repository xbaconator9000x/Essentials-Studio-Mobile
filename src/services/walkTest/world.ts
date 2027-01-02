/**
 * Walks a player around a project's maps by the rules of Pokémon Essentials: what blocks the
 * way, what starts an event, and what its commands do. It has no screen of its own and never
 * writes to the project. `update` moves time on; `ui` says what the player has to answer.
 */
import type { EncounterTable } from "../../types/pbsEntityTypes";
import { WildSteps } from "./encounters";
import type { Sound, SoundKind } from "./music";
import type { EventCommand, EventPage, MoveCommand, MoveRoute, RpgEvent } from "../../types";
import type { MapConnection } from "../mapConnections";
import { NeedsPlayer, plainText, readCondition, runStatement, splitScript, UnknownScript, type ScriptHost } from "./script";

export interface WalkMap {
  id: number;
  name: string;
  width: number;
  height: number;
  tiles: number[];
  passages: number[];
  priorities: number[];
  terrainTags: number[];
  events: RpgEvent[];
  /** Starts when the player arrives. Null leaves what is playing alone. */
  bgm?: Sound | null;
  bgs?: Sound | null;
}

export interface CommonEvent { id: number; name: string; trigger: number; switch_id: number; list: EventCommand[] }

export interface WalkSetup {
  /** Null when the project has no such map. */
  loadMap(id: number): Promise<WalkMap | null>;
  connections?: readonly MapConnection[];
  commonEvents?: readonly (CommonEvent | null)[];
  switchNames?: readonly string[];
  variableNames?: readonly string[];
  playerSprite?: string;
  playerRunSprite?: string;
  encounters?: ReadonlyMap<number, readonly EncounterTable[]>;
  music?: WalkSound;
  /** The hour of the day, for encounters that depend on it. */
  hour?: () => number;
  /** From 0 up to 1, as Math.random. */
  random?: () => number;
}

/** Where the game's music and sounds go. */
export interface WalkSound {
  play(kind: SoundKind, sound: Sound | null): unknown;
  fade(kind: "bgm" | "bgs", seconds: number): void;
  playing(kind: "bgm" | "bgs"): Sound | null;
}

export type Direction = 2 | 4 | 6 | 8;
export type WalkUi =
  | { kind: "message"; text: string; /** Under Graphics, without its ending. */ picture?: string }
  | { kind: "choice"; text: string; options: string[]; cancel: number | null }
  | { kind: "number"; text: string; digits: number; value: number };

export interface WalkNote {
  /** What happened, in plain words. */
  text: string;
  /** Something wrong with the project, rather than something the walk test cannot do. */
  problem: boolean;
  mapId: number;
  eventId?: number;
}

const DX: Record<number, number> = { 2: 0, 4: -1, 6: 1, 8: 0 };
const DY: Record<number, number> = { 2: 1, 4: 0, 6: 0, 8: -1 };
const LEDGE = 1, ICE = 12, NEUTRAL = 13, BRIDGE = 15, WATERFALL = 8;
const WATER = new Set([5, 6, 7, 8, 9, 18, 19, 20, 21]);
const asSound = (file: unknown): Sound | null => {
  const { name, volume, pitch } = (file ?? {}) as Partial<Sound>;
  return typeof name === "string" && name ? { name, volume: Number(volume ?? 100), pitch: Number(pitch ?? 100) } : null;
};
const opposite = (direction: number) => (10 - direction) as Direction;
/** Seconds to cross one tile at each move speed. */
const stepTime = (speed: number) => speed >= 6 ? 0.05 : speed === 5 ? 0.1 : 2 / 2 ** Math.max(1, speed);
const restTime = (frequency: number) => (40 - frequency * 2) * (6 - frequency) / 40;

export class Actor {
  x: number;
  y: number;
  /** Where it is drawn, part way between tiles while it moves. */
  drawX: number;
  drawY: number;
  lift = 0;
  direction: Direction = 2;
  pattern = 0;
  sprite = "";
  tileId = 0;
  opacity = 255;
  hidden = false;
  /** Seconds left of the "!" over its head. */
  alert = 0;
  speed = 3;
  frequency = 6;
  walkAnimation = true;
  stepAnimation = false;
  directionFixed = false;
  through = false;
  onTop = false;
  width = 1;
  height = 1;

  private from: { x: number; y: number; jump: number } | null = null;
  private moved = 0;
  private animated = 0;
  basePattern = 0;
  rested = 0;
  wait = 0;
  forced: { route: MoveRoute; index: number } | null = null;
  route: { route: MoveRoute; index: number } | null = null;

  constructor(x: number, y: number) { this.x = this.drawX = x; this.y = this.drawY = y; }

  get moving() { return this.from !== null; }
  covers(x: number, y: number) { return x >= this.x && x < this.x + this.width && y > this.y - this.height && y <= this.y; }

  place(x: number, y: number) { this.x = this.drawX = x; this.y = this.drawY = y; this.from = null; this.lift = 0; }

  glide(x: number, y: number, jump = 0) {
    this.from = { x: this.x, y: this.y, jump };
    this.moved = 0;
    this.x = x;
    this.y = y;
  }

  turn(direction: number) {
    if (!this.directionFixed && [2, 4, 6, 8].includes(direction)) this.direction = direction as Direction;
  }

  /** True on the update in which it arrives. */
  advance(seconds: number): boolean {
    let arrived = false;
    if (this.alert > 0) this.alert = Math.max(0, this.alert - seconds);
    if (this.from) {
      this.moved += seconds;
      const tiles = this.from.jump ? Math.max(1, Math.abs(this.x - this.from.x) + Math.abs(this.y - this.from.y)) : 1;
      const part = Math.min(1, this.moved / (stepTime(this.from.jump ? 3 : this.speed) * tiles));
      this.drawX = this.from.x + (this.x - this.from.x) * part;
      this.drawY = this.from.y + (this.y - this.from.y) * part;
      this.lift = this.from.jump * 4 * part * (1 - part);
      if (part === 1) { this.from = null; this.rested = 0; arrived = true; }
    } else this.rested += seconds;
    if (this.stepAnimation || (this.walkAnimation && (this.from || arrived))) {
      this.animated += seconds;
      const frame = stepTime(this.speed) / 2 * (this.speed >= 5 ? 2 : 1);
      while (this.animated >= frame) { this.animated -= frame; this.pattern = (this.pattern + 1) % 4; }
    } else if (this.rested > 0.05) { this.pattern = this.basePattern; this.animated = 0; }
    return arrived;
  }
}

export class EventActor extends Actor {
  readonly event: RpgEvent;
  page: EventPage | null = null;
  erased = false;
  starting = false;
  locked = false;
  trigger = -1;
  moveType = 0;
  parallel: Interpreter | null = null;
  pageDirection = 0;
  readonly temp = new Set<string>();
  /** Tiles away at which a trainer or guard notices the player, from its name. */
  readonly sight: number | null;
  readonly counter: number | null;

  constructor(event: RpgEvent) {
    super(event.x, event.y);
    this.event = event;
    this.through = true;
    const size = event.name.match(/size\((\d+),(\d+)\)/i);
    if (size) { this.width = Math.max(1, Number(size[1])); this.height = Math.max(1, Number(size[2])); }
    this.sight = Number(event.name.match(/(?:sight|trainer)\((\d+)\)/i)?.[1] ?? NaN);
    if (Number.isNaN(this.sight)) this.sight = null;
    this.counter = Number(event.name.match(/counter\((\d+)\)/i)?.[1] ?? NaN);
    if (Number.isNaN(this.counter)) this.counter = null;
  }

  get list(): EventCommand[] { return this.page?.list ?? []; }
  start() { if (this.list.length > 1) this.starting = true; }
}

/** Runs one list of commands, a little at a time. */
class Interpreter {
  private readonly world: WalkWorld;
  private readonly isRoot: boolean;
  private list: EventCommand[] | null = null;
  private index = 0;
  eventId = 0;
  mapId = 0;
  private branch = new Map<number, unknown>();
  private wait = 0;
  private waitForMoves = false;
  private child: Interpreter | null = null;
  private readonly depth: number;
  /** Answers given so far to the script being run now. */
  private answers: unknown[] = [];
  private statements: string[] | null = null;

  constructor(world: WalkWorld, main: boolean, depth = 0) { this.world = world; this.isRoot = main; this.depth = depth; }

  get running() { return this.list !== null; }

  setup(list: EventCommand[], eventId: number) {
    this.list = list;
    this.index = 0;
    this.eventId = eventId;
    this.mapId = this.world.map.id;
    this.branch.clear();
    this.wait = 0;
    this.waitForMoves = false;
    this.joined = null;
    this.child = null;
    this.answers = [];
    this.statements = null;
  }

  stop() { this.list = null; this.child = null; }

  update(seconds: number) {
    if (!this.list) return;
    if (this.wait > 0) { this.wait -= seconds; if (this.wait > 0) return; }
    // Commands here belong to the map the event is on. It has no event once the player leaves.
    if (this.world.map.id !== this.mapId) this.eventId = 0;
    let time = seconds;
    // Enough for any real event. A loop that never waits carries on next time.
    for (let count = 0; count < 200; count++) {
      if (!this.list || this.world.busy) return;
      if (this.child) {
        this.child.update(time);
        time = 0;
        if (this.child?.running) return;
        this.child = null;
      }
      if (this.waitForMoves) {
        if (this.world.anyForcedMoves()) return;
        this.waitForMoves = false;
      }
      if (this.wait > 0) return;
      this.passJoined();
      const command = this.list[this.index];
      if (!command) { this.finish(); return; }
      if (!this.run(command)) return;
      this.index++;
    }
  }

  private finish() {
    this.list = null;
    if (this.isRoot) this.world.finished(this.eventId);
  }

  /** Move to just before the next command at this depth. */
  private skip() {
    const list = this.list!;
    const depth = list[this.index].indent;
    while (this.index + 1 < list.length && list[this.index + 1].indent !== depth) this.index++;
    return true;
  }

  /** The text of a command and the lines that belong to it. Leaves index on the last. */
  private lines(continuation: number, joiner: string): string {
    const list = this.list!;
    let text = String(list[this.index].parameters[0] ?? "");
    while (list[this.index + 1]?.code === continuation) {
      const more = String(list[++this.index].parameters[0] ?? "");
      text += (joiner === " " && (!more || text.endsWith(" ")) ? "" : joiner) + more;
    }
    return text;
  }

  private character(id: unknown): Actor | null {
    if (id === -1) return this.world.player;
    return this.world.eventActor(id === 0 ? this.eventId : Number(id));
  }

  private read(id: unknown) { return this.world.numberOf(Number(id)); }

  /** False to try the same command again on the next update. */
  private run(command: EventCommand): boolean {
    const { world } = this;
    const p = command.parameters;
    const list = this.list!;
    switch (command.code) {
      case 101: {
        if (world.ui) return false;
        const text = world.text(this.lines(401, " "));
        const next = list[this.index + 1];
        if (next?.code === 102) { this.index++; this.choices(text); return true; }
        if (next?.code === 103) { this.index++; this.number(text); return true; }
        if (text) world.ask({ kind: "message", text }, () => {});
        return true;
      }
      case 102: if (world.ui) return false; this.choices(""); return true;
      case 103: if (world.ui) return false; this.number(""); return true;
      case 402: return this.arm(command, p[0]);
      case 403: return this.arm(command, "cancel");
      case 106: this.wait = Number(p[0]) / 20; return true;
      case 108: this.lines(408, "\n"); return true;
      case 111: return this.condition(command);
      case 411:
        if (this.branch.get(command.indent) === false) { this.branch.delete(command.indent); return true; }
        return this.skip();
      case 413: {
        while (this.index > 0) if (list[--this.index].indent === command.indent) return true;
        return true;
      }
      case 113: {
        for (let i = this.index + 1; i < list.length; i++) {
          if (list[i].code === 413 && list[i].indent < command.indent) { this.index = i; return true; }
        }
        return true;
      }
      case 115: this.index = list.length; return true;
      case 116: {
        const event = world.eventActor(this.eventId);
        if (event) { event.erased = true; world.refreshEvent(event); }
        return true;
      }
      case 117: {
        const common = world.commonEvent(Number(p[0]));
        if (!common) { world.note(`Calls common event ${p[0]}, which does not exist.`, true, this.eventId); return true; }
        if (this.depth > 50) { world.note(`Common event ${common.id} keeps calling itself.`, true, this.eventId); return true; }
        this.child = new Interpreter(world, false, this.depth + 1);
        this.child.setup(common.list, this.eventId);
        return true;
      }
      case 119: {
        const label = list.findIndex((other) => other.code === 118 && other.parameters[0] === p[0]);
        if (label >= 0) this.index = label;
        else world.note(`Jumps to the label “${p[0]}”, which is not in the event.`, true, this.eventId);
        return true;
      }
      case 121:
        for (let id = Number(p[0]); id <= Number(p[1]); id++) world.setSwitch(id, p[2] === 0);
        return true;
      case 122: this.variables(p); return true;
      case 123: if (this.eventId > 0) world.setSelfSwitch(this.mapId, this.eventId, String(p[0]), p[1] === 0); return true;
      case 125: world.money += (p[0] === 1 ? -1 : 1) * (p[1] === 0 ? Number(p[2]) : this.read(p[2])); return true;
      case 201: {
        const place = p[0] === 0 ? [p[1], p[2], p[3]].map(Number) : [p[1], p[2], p[3]].map((id) => this.read(id));
        world.transfer(place[0], place[1], place[2], Number(p[4]), this.eventId);
        this.index++;
        return false;
      }
      case 202: {
        const actor = this.character(p[0]);
        if (!actor) return true;
        if (p[1] === 0) actor.place(Number(p[2]), Number(p[3]));
        else if (p[1] === 1) actor.place(this.read(p[2]), this.read(p[3]));
        else {
          const other = this.character(p[2]);
          if (other) { const { x, y } = actor; actor.place(other.x, other.y); other.place(x, y); }
        }
        actor.turn(Number(p[4]));
        return true;
      }
      case 208: world.player.hidden = p[0] === 0; return true;
      case 209: {
        const actor = this.character(p[0]);
        const route = p[1] as MoveRoute | undefined;
        if (!actor) world.note(`Moves event ${p[0]}, which is not on this map.`, true, this.eventId);
        else if (route && Array.isArray(route.list)) actor.forced = { route, index: 0 };
        // The same steps again, kept by RPG Maker XP for its own list.
        while (list[this.index + 1]?.code === 509) this.index++;
        return true;
      }
      case 210: this.waitForMoves = true; return true;
      case 355: return this.script();
      case 241: world.sound("bgm", p[0]); return true;
      case 242: world.fade("bgm", Number(p[0])); return true;
      case 245: world.sound("bgs", p[0]); return true;
      case 246: world.fade("bgs", Number(p[0])); return true;
      case 247: world.keepMusic(); return true;
      case 248: world.returnMusic(); return true;
      case 249: world.sound("me", p[0]); return true;
      case 250: world.sound("se", p[0]); return true;
      case 301: case 302: case 303: case 351: case 352: case 353: case 354:
        world.note(`Skipped a command the walk test does not have (${SKIPPED[command.code]}).`, false, this.eventId);
        return true;
      default: return true;
    }
  }

  private arm(command: EventCommand, value: unknown): boolean {
    if (this.branch.get(command.indent) === value) { this.branch.delete(command.indent); return true; }
    return this.skip();
  }

  /** Essentials joins Show Choices commands that follow one another into one longer list. */
  private choices(text: string) {
    const list = this.list!;
    const depth = list[this.index].indent;
    const options: string[] = [];
    const results: { at: number; value: unknown }[] = [];
    let cancel: { at: number; value: unknown } | null = null;
    let at = this.index;
    const closes: number[] = [];
    for (;;) {
      const [choices, cancelType] = list[at].parameters as [string[], number];
      const first = results.length;
      choices.forEach((choice, i) => { options.push(this.world.text(String(choice))); results.push({ at, value: i }); });
      if (cancelType === 5) cancel = { at, value: "cancel" };
      else if (cancelType > 0) cancel = results[first + cancelType - 1] ?? cancel;
      let end = at + 1;
      while (end < list.length && !(list[end].indent === depth && ![402, 403].includes(list[end].code))) end++;
      closes.push(end);
      if (list[end]?.code !== 404 || list[end + 1]?.code !== 102 || list[end + 1].indent !== depth) break;
      at = end + 1;
    }
    const last = closes[closes.length - 1];
    if (options.length === 0) return;
    this.world.ask({ kind: "choice", text, options, cancel: cancel ? options.length : null }, (answer) => {
      const picked = Number(answer) < results.length ? results[Number(answer)] : cancel;
      if (!picked) return;
      this.branch.set(depth, picked.value);
      this.joined = closes.length > 1 ? { close: closes.find((close) => close > picked.at)!, last } : null;
      this.index = picked.at + 1;
    });
  }

  /** After one of several joined choice lists, where that list ends and where they all do. */
  private joined: { close: number; last: number } | null = null;

  /** Leaving one joined list passes over the rest. */
  private passJoined() {
    if (this.joined && this.index >= this.joined.close) { this.index = this.joined.last; this.joined = null; }
  }

  private number(text: string) {
    const [id, digits] = this.list![this.index].parameters.map(Number);
    this.world.ask({ kind: "number", text, digits: Math.max(1, digits || 1), value: this.read(id) },
      (answer) => this.world.setVariable(id, Number(answer)));
  }

  private variables(p: unknown[]) {
    const { world } = this;
    let value: number;
    const n = (i: number) => Number(p[i]);
    switch (p[3]) {
      case 0: value = n(4); break;
      case 1: value = this.read(p[4]); break;
      case 2: value = n(4) + Math.floor(world.random() * (n(5) - n(4) + 1)); break;
      case 6: {
        const actor = this.character(p[4]);
        value = !actor ? 0 : p[5] === 0 ? actor.x : p[5] === 1 ? actor.y : p[5] === 2 ? actor.direction
          : p[5] === 5 ? world.terrainAt(actor.x, actor.y) : 0;
        break;
      }
      case 7: value = p[4] === 0 ? world.map.id : p[4] === 2 ? world.money : p[4] === 3 ? world.steps : 0; break;
      default: value = 0;
    }
    for (let id = n(0); id <= n(1); id++) {
      const old = world.numberOf(id);
      const next = p[2] === 0 ? value : p[2] === 1 ? old + value : p[2] === 2 ? old - value : p[2] === 3 ? old * value
        : value === 0 ? old : p[2] === 4 ? Math.floor(old / value) : ((old % value) + value) % value;
      world.setVariable(id, Math.max(-99999999, Math.min(99999999, next)));
    }
  }

  private condition(command: EventCommand): boolean {
    const { world } = this;
    const p = command.parameters;
    let result = false;
    switch (p[0]) {
      case 0: result = world.switchIsOn(Number(p[1]), this.eventId) === (p[2] === 0); break;
      case 1: {
        const left = this.read(p[1]);
        const right = p[2] === 0 ? Number(p[3]) : this.read(p[3]);
        result = [left === right, left >= right, left <= right, left > right, left < right, left !== right][Number(p[4])] ?? false;
        break;
      }
      case 2: result = this.eventId > 0 && world.getSelfSwitch(this.mapId, this.eventId, String(p[1])) === (p[2] === 0); break;
      case 6: result = this.character(p[1])?.direction === p[2]; break;
      case 7: result = p[2] === 0 ? world.money >= Number(p[1]) : world.money <= Number(p[1]); break;
      case 12: {
        const source = String(p[1]);
        try {
          result = readCondition(source, world.scriptHost(this.mapId, this.eventId), this.answers, () => {});
        } catch (cause) {
          if (cause instanceof NeedsPlayer) return this.askFor(cause);
          if (!(cause instanceof UnknownScript)) throw cause;
          if (!this.asksPlayer) {
            world.note(`Took a condition as false: ${source}`, false, this.eventId);
          } else if (this.answers.length === 0) {
            if (world.ui) return false;
            world.ask({ kind: "choice", text: `The game checks this here:\n${source}\nWhat should it say?`, options: ["True", "False"], cancel: null },
              (answer) => this.answers.push(answer === 0));
            return false;
          } else result = this.answers[0] === true;
        }
        this.answers = [];
        break;
      }
    }
    this.branch.set(command.indent, result);
    if (result) { this.branch.delete(command.indent); return true; }
    return this.skip();
  }

  /** An event in the background must not stop the player with questions. */
  private get asksPlayer(): boolean { return this.world.isMain(this); }

  private askFor(cause: NeedsPlayer): false {
    const { world } = this;
    if (world.ui) return false;
    if (!this.asksPlayer) { this.answers.push(0); return false; }
    const { question } = cause;
    world.ask(question.kind === "message" ? question : { ...question, cancel: null }, (answer) => this.answers.push(answer));
    return false;
  }

  private script(): boolean {
    const { world } = this;
    // A line that sent someone walking has to finish before the next.
    if (this.statements && world.anyForcedMoves()) return false;
    const at = this.index;
    if (!this.statements) this.statements = splitScript(this.lines(655, "\n"));
    this.index = at;
    while (this.statements.length) {
      const statement = this.statements[0];
      try {
        runStatement(statement, world.scriptHost(this.mapId, this.eventId), this.answers, () => {});
      } catch (cause) {
        if (cause instanceof NeedsPlayer) return this.askFor(cause);
        if (!(cause instanceof UnknownScript)) throw cause;
        world.note(`Skipped a script: ${statement.split("\n")[0]}${statement.includes("\n") ? " …" : ""}`, false, this.eventId);
      }
      this.answers = [];
      this.statements.shift();
      // A script can move someone or ask something. Let that finish first.
      if (world.busy || world.anyForcedMoves()) { if (this.statements.length) return false; this.waitForMoves = true; }
    }
    this.statements = null;
    this.lines(655, "\n");
    return true;
  }

  descends(from: Interpreter): boolean { return this === from || (this.child !== null && this.child.descends(from)); }
}

const SKIPPED: Record<number, string> = {
  301: "battle", 302: "shop", 303: "name entry", 351: "menu", 352: "save screen", 353: "game over", 354: "return to title",
};

export class WalkWorld {
  map!: WalkMap;
  player = new Actor(0, 0);
  events: EventActor[] = [];
  ui: WalkUi | null = null;
  /** The choice the direction pad is on. */
  picked = 0;
  readonly badges = new Set<number>();
  money = 3000;
  steps = 0;
  surfing = false;
  /** Walk through anything, as Ctrl does in the game's debug mode. */
  ghost = false;
  /** Meet wild Pokémon in grass, caves and water. */
  wild = true;
  notes: WalkNote[] = [];
  /** Goes up whenever something visible changed. */
  version = 0;
  /** Maps joined to this one, at their position on it. */
  neighbours: { map: WalkMap; x: number; y: number; events: EventActor[] }[] = [];
  loading = false;
  readonly switches = new Map<number, boolean>();
  readonly variables = new Map<number, unknown>();
  private readonly selfSwitches = new Set<string>();
  readonly random: () => number;

  private readonly setup: WalkSetup;
  private readonly main = new Interpreter(this, true);
  private readonly commonParallel = new Map<number, Interpreter>();
  private reply: ((answer: number) => void) | null = null;
  private needRefresh = false;
  private held: Direction | 0 = 0;
  private heldFor = 0;
  private walked = false;
  private running = false;
  private sliding = false;
  private readonly loaded = new Map<number, Promise<WalkMap | null>>();
  private stuckOn = { key: "", count: 0 };
  private visit = 0;
  private readonly wildSteps = new WildSteps();
  private kept: { bgm: Sound | null; bgs: Sound | null } | null = null;

  constructor(setup: WalkSetup) {
    this.setup = setup;
    this.random = setup.random ?? Math.random;
    this.player.sprite = setup.playerSprite ?? "";
  }

  /** Nothing else happens while the player has something to read or a map is opening. */
  get busy() { return this.ui !== null || this.loading; }
  /** The event the player is waiting on, if any. */
  get runningEvent(): number | null { return this.main.running ? this.main.eventId : null; }

  text(raw: string) { return plainText(raw, (id) => this.variables.get(id) ?? 0); }

  note(text: string, problem: boolean, eventId?: number) {
    if (this.notes.some((note) => note.text === text && note.mapId === this.map.id && note.eventId === eventId)) return;
    this.notes = [...this.notes, { text, problem, mapId: this.map.id, eventId: eventId || undefined }];
    this.version++;
  }

  ask(ui: WalkUi, reply: (answer: number) => void) { this.ui = ui; this.picked = 0; this.reply = reply; this.version++; }

  /** The answer to `ui`: a choice's position, a number, or 0 for a message. */
  answer(value = 0) {
    const reply = this.reply;
    this.ui = null;
    this.reply = null;
    this.version++;
    reply?.(value);
  }

  // Switches and variables

  getSwitch(id: number) { return this.switches.get(id) ?? false; }
  setSwitch(id: number, value: boolean) {
    if (this.getSwitch(id) === value) return;
    this.switches.set(id, value);
    this.needRefresh = true;
    this.version++;
  }
  /** Essentials runs a switch named “s:something” as a script. */
  switchIsOn(id: number, eventId: number): boolean {
    const name = this.setup.switchNames?.[id];
    if (!name?.startsWith("s:")) return this.getSwitch(id);
    try {
      return readCondition(name.slice(2), this.scriptHost(this.map.id, eventId));
    } catch (cause) {
      if (!(cause instanceof UnknownScript || cause instanceof NeedsPlayer)) throw cause;
      this.note(`Switch ${id} is a script the walk test cannot run, so it stays off: ${name.slice(2)}`, false);
      return false;
    }
  }
  setVariable(id: number, value: unknown) {
    if (this.variables.get(id) === value) return;
    this.variables.set(id, value);
    this.needRefresh = true;
    this.version++;
  }
  numberOf(id: number): number {
    const value = this.variables.get(id) ?? 0;
    return typeof value === "number" ? value : 0;
  }
  getSelfSwitch(map: number, event: number, name: string) { return this.selfSwitches.has(`${map}/${event}/${name}`); }
  setSelfSwitch(map: number, event: number, name: string, value: boolean) {
    const key = `${map}/${event}/${name}`;
    if (this.selfSwitches.has(key) === value) return;
    if (value) this.selfSwitches.add(key); else this.selfSwitches.delete(key);
    this.needRefresh = true;
    this.version++;
  }

  // Music and sounds

  sound(kind: SoundKind, file: unknown) { this.setup.music?.play(kind, asSound(file)); }
  fade(kind: "bgm" | "bgs", seconds: number) { this.setup.music?.fade(kind, seconds || 0); }
  keepMusic() {
    const { music } = this.setup;
    if (music) this.kept = { bgm: music.playing("bgm"), bgs: music.playing("bgs") };
  }
  returnMusic() {
    if (!this.kept) return;
    this.setup.music?.play("bgm", this.kept.bgm);
    this.setup.music?.play("bgs", this.kept.bgs);
  }

  commonEvent(id: number) { return this.setup.commonEvents?.[id] ?? null; }
  eventActor(id: number) { return this.events.find((event) => event.event.id === id) ?? null; }
  anyForcedMoves() { return this.player.forced !== null || this.events.some((event) => event.forced !== null); }
  isMain(interpreter: Interpreter) { return this.main.descends(interpreter); }

  scriptHost(mapId: number, eventId: number): ScriptHost {
    return {
      mapId, eventId,
      getSwitch: (id) => this.getSwitch(id), setSwitch: (id, value) => this.setSwitch(id, value),
      getVariable: (id) => this.variables.get(id) ?? 0, setVariable: (id, value) => this.setVariable(id, value),
      getSelfSwitch: (map, event, name) => this.getSelfSwitch(map, event, name),
      setSelfSwitch: (map, event, name, value) => this.setSelfSwitch(map, event, name, value),
      getTempSwitch: (event, name) => this.eventActor(event)?.temp.has(name) ?? false,
      setTempSwitch: (event, name, value) => {
        const actor = this.eventActor(event);
        if (value) actor?.temp.add(name); else actor?.temp.delete(name);
        this.needRefresh = true;
      },
      character: (id) => {
        const actor = id === -1 ? this.player : this.eventActor(id);
        return actor && {
          x: actor.x, y: actor.y, direction: actor.direction, turn: (direction) => actor.turn(direction),
          erase: () => { if (actor instanceof EventActor) { actor.erased = true; this.refreshEvent(actor); } },
        };
      },
      money: (change = 0) => (this.money += change),
      badges: this.badges,
      noticePlayer: (id) => this.noticePlayer(id),
      text: (raw) => this.text(raw),
    };
  }

  /** A trainer's “!”, then the walk up to the player. */
  private noticePlayer(id: number) {
    const event = this.eventActor(id);
    if (!event) return;
    const { x, y } = event;
    const direction = Math.abs(this.player.x - x) > Math.abs(this.player.y - y)
      ? (this.player.x < x ? 4 : 6) : this.player.y < y ? 8 : 2;
    const gap = Math.max(Math.abs(this.player.x - x), Math.abs(this.player.y - y)) - 1;
    event.turn(direction);
    event.alert = 0.8;
    const list: MoveCommand[] = [{ code: 15, parameters: [16] }];
    for (let i = 0; i < gap; i++) list.push({ code: 12, parameters: [] });
    event.forced = { route: { repeat: false, skippable: true, list: [...list, { code: 0, parameters: [] }] }, index: 0 };
    this.player.turn(opposite(direction));
  }

  // Maps

  private open(id: number): Promise<WalkMap | null> {
    let map = this.loaded.get(id);
    if (!map) {
      map = this.setup.loadMap(id);
      map.catch(() => this.loaded.delete(id));
      this.loaded.set(id, map);
      // Long journeys must not keep every map in memory.
      if (this.loaded.size > 12) this.loaded.delete(this.loaded.keys().next().value!);
    }
    return map;
  }

  async enter(id: number, x: number, y: number, direction = 0): Promise<boolean> {
    const visit = ++this.visit;
    this.loading = true;
    this.version++;
    try {
      const map = await this.open(id);
      if (visit !== this.visit) return false;
      if (!map) return false;
      this.arrive(map, x, y);
      this.player.turn(direction);
      return true;
    } finally {
      if (visit === this.visit) { this.loading = false; this.version++; }
    }
  }

  private arrive(map: WalkMap, x: number, y: number) {
    this.map = map;
    this.neighbours = [];
    this.events = map.events.map((event) => new EventActor(event));
    this.player.place(x, y);
    this.sliding = false;
    this.wildSteps.reset();
    if (map.bgm) this.setup.music?.play("bgm", map.bgm);
    if (map.bgs) this.setup.music?.play("bgs", map.bgs);
    if (this.surfing && !WATER.has(this.terrainAt(x, y))) this.surfing = false;
    this.events.forEach((event) => this.refreshEvent(event));
    void this.joinNeighbours(map);
  }

  private async joinNeighbours(map: WalkMap) {
    const joined = (this.setup.connections ?? []).flatMap((c) => c.map1 === map.id
      ? [{ id: c.map2, mine: [c.dir1, c.offset1] as const, theirs: [c.dir2, c.offset2] as const }]
      : c.map2 === map.id ? [{ id: c.map1, mine: [c.dir2, c.offset2] as const, theirs: [c.dir1, c.offset1] as const }] : []);
    for (const { id, mine, theirs } of joined) {
      const other = await this.open(id).catch(() => null);
      if (this.map !== map) return;
      if (this.neighbours.some((near) => near.map.id === id)) continue;
      if (!other) { this.note(`Connected to map ${id}, which does not exist.`, true); continue; }
      const a = edgePoint(map, ...mine), b = edgePoint(other, ...theirs);
      const events = other.events.map((event) => new EventActor(event));
      this.neighbours = [...this.neighbours, { map: other, x: a.x - b.x, y: a.y - b.y, events }];
      events.forEach((event) => this.choosePage(event, other.id));
      this.version++;
    }
  }

  transfer(id: number, x: number, y: number, direction: number, eventId: number) {
    const from = this.map;
    void this.enter(id, x, y, direction).then((arrived) => {
      if (this.map === from && !arrived) {
        this.note(`Sends the player to map ${id}, which does not exist.`, true, eventId);
        return;
      }
      if (!arrived) return;
      if (!this.inside(x, y)) {
        this.player.place(Math.max(0, Math.min(this.map.width - 1, x)), Math.max(0, Math.min(this.map.height - 1, y)));
        this.note(`The player arrives at ${x}, ${y}, which is off the edge of this map.`, true);
      } else if (![2, 4, 6, 8].some((d) => this.canGo(this.player, x, y, d as Direction))) {
        this.note(`The player arrives at ${x}, ${y} and cannot move from there.`, true);
      }
    }, (cause) => this.note(`Map ${id} could not be opened: ${cause instanceof Error ? cause.message : String(cause)}`, true, eventId));
  }

  /** Put the player somewhere else on this map. */
  drop(x: number, y: number) {
    if (!this.inside(x, y) || this.main.running || this.loading) return false;
    this.player.place(x, y);
    this.player.forced = null;
    this.surfing = WATER.has(this.terrainAt(x, y));
    this.version++;
    return true;
  }

  /** The nearest tile to here that a player can stand on and walk away from. */
  nearestFree(x: number, y: number): { x: number; y: number } {
    let best = { x: Math.max(0, Math.min(this.map.width - 1, x)), y: Math.max(0, Math.min(this.map.height - 1, y)) };
    let nearest = Infinity;
    for (let ty = 0; ty < this.map.height; ty++) for (let tx = 0; tx < this.map.width; tx++) {
      const distance = (tx - x) ** 2 + (ty - y) ** 2;
      if (distance >= nearest || WATER.has(this.terrainAt(tx, ty)) || this.events.some((event) => event.page && event.covers(tx, ty))) continue;
      if (!this.tileAllows(tx, ty, 0, true) || ![2, 4, 6, 8].some((d) => this.canGo(this.player, tx, ty, d as Direction))) continue;
      best = { x: tx, y: ty };
      nearest = distance;
    }
    return best;
  }

  inside(x: number, y: number) { return x >= 0 && y >= 0 && x < this.map.width && y < this.map.height; }

  /** The tag of the topmost tile that has one. */
  terrainAt(x: number, y: number, map = this.map): number {
    for (const id of tilesAt(map, x, y)) {
      const tag = map.terrainTags[id] ?? 0;
      if (tag === BRIDGE) continue;
      if (id && tag && tag !== NEUTRAL) return tag;
    }
    return 0;
  }

  onBush(x: number, y: number) { return this.inside(x, y) && tilesAt(this.map, x, y).some((id) => id > 0 && (this.map.passages[id] & 0x40) !== 0); }
  private isCounter(x: number, y: number) { return tilesAt(this.map, x, y).some((id) => id > 0 && (this.map.passages[id] & 0x80) !== 0); }

  /** Whether the ground here lets a character leave or arrive on that side. Direction 0 asks about all sides together. */
  private tileAllows(x: number, y: number, direction: number, player: boolean, map = this.map): boolean {
    if (x < 0 || y < 0 || x >= map.width || y >= map.height) return false;
    const bit = direction ? 1 << (direction / 2 - 1) : 0;
    if (map === this.map) {
      for (const event of this.events) {
        if (event.tileId <= 0 || event.through || !event.covers(x, y) || map.terrainTags[event.tileId] === NEUTRAL) continue;
        const passage = map.passages[event.tileId] ?? 0;
        if (passage & bit || (passage & 0x0f) === 0x0f) return false;
        if (!map.priorities[event.tileId]) return true;
      }
    }
    for (const id of tilesAt(map, x, y)) {
      if (id <= 0) continue;
      const tag = map.terrainTags[id] ?? 0;
      if (player && tag === BRIDGE) continue;
      if (player && this.surfing && WATER.has(tag) && tag !== WATERFALL) return true;
      if (tag === NEUTRAL) continue;
      if (!player && tag === ICE) return false;
      const passage = map.passages[id] ?? 0;
      if (passage & bit || (passage & 0x0f) === 0x0f) return false;
      if (!map.priorities[id]) return true;
    }
    return true;
  }

  /** Whether a character standing at x, y can step that way. */
  canGo(actor: Actor, x: number, y: number, direction: Direction): boolean {
    const player = actor === this.player;
    const nx = x + DX[direction], ny = y + DY[direction];
    if (!this.inside(nx, ny)) return player && this.edgeOpen(nx, ny, direction, x, y);
    if (actor.through || (player && this.ghost)) return true;
    if (!player && this.terrainAt(nx, ny) === LEDGE) return false;
    if (!this.tileAllows(x, y, direction, player) || !this.tileAllows(nx, ny, opposite(direction), player)) return false;
    for (const event of this.events) {
      if (event === actor || event.through || !event.page || !event.covers(nx, ny)) continue;
      if (!player || event.sprite !== "") return false;
    }
    return player || this.player.through || actor.sprite === "" || !this.player.covers(nx, ny);
  }

  private canStep(actor: Actor, direction: Direction): boolean {
    for (let w = 0; w < actor.width; w++) for (let h = 0; h < actor.height; h++) {
      if ((direction === 2 && h > 0) || (direction === 8 && h < actor.height - 1) || (direction === 4 && w > 0) || (direction === 6 && w < actor.width - 1)) continue;
      if (!this.canGo(actor, actor.x + w, actor.y - h, direction)) return false;
    }
    return true;
  }

  private across(x: number, y: number) {
    return this.neighbours.find((n) => x >= n.x && y >= n.y && x < n.x + n.map.width && y < n.y + n.map.height);
  }

  private edgeOpen(nx: number, ny: number, direction: Direction, x: number, y: number): boolean {
    const next = this.across(nx, ny);
    if (!next) return false;
    if (this.ghost) return true;
    return this.tileAllows(x, y, direction, true) && this.tileAllows(nx - next.x, ny - next.y, opposite(direction), true, next.map)
      && !next.events.some((event) => event.page && !event.through && event.sprite !== "" && event.covers(nx - next.x, ny - next.y));
  }

  // Events

  private choosePage(event: EventActor, mapId = this.map.id): EventPage | null {
    const page = event.erased ? null : [...event.event.pages].reverse().find(({ condition: c }) =>
      !(c.switch1_valid && !this.switchIsOn(c.switch1_id, event.event.id))
      && !(c.switch2_valid && !this.switchIsOn(c.switch2_id, event.event.id))
      && !(c.variable_valid && this.numberOf(c.variable_id) < c.variable_value)
      && !(c.self_switch_valid && !this.getSelfSwitch(mapId, event.event.id, c.self_switch_ch))) ?? null;
    if (page === event.page) return page;
    event.page = page;
    event.starting = false;
    event.parallel = null;
    event.forced = null;
    event.sprite = page?.graphic.character_name ?? "";
    event.tileId = page?.graphic.tile_id ?? 0;
    event.through = page?.through ?? true;
    event.trigger = page?.trigger ?? -1;
    event.moveType = page?.move_type ?? 0;
    event.route = page ? { route: page.move_route, index: 0 } : null;
    if (page) {
      // Someone turned to the player stays that way unless the new page faces elsewhere.
      if (event.pageDirection !== page.graphic.direction && [2, 4, 6, 8].includes(page.graphic.direction)) {
        event.direction = page.graphic.direction as Direction;
      }
      event.pageDirection = page.graphic.direction;
      event.pattern = event.basePattern = page.graphic.pattern;
      event.opacity = page.graphic.opacity;
      event.speed = page.move_speed;
      event.frequency = page.move_frequency;
      event.walkAnimation = page.walk_anime;
      event.stepAnimation = page.step_anime;
      event.directionFixed = page.direction_fix;
      event.onTop = page.always_on_top;
    }
    this.version++;
    return page;
  }

  refreshEvent(event: EventActor) {
    const before = event.page;
    if (this.choosePage(event) !== before && event.trigger === 4) event.parallel = new Interpreter(this, false);
  }

  /** Whether the player sets this event off by standing on it, rather than facing it. */
  private stoodOn(event: EventActor): boolean {
    if (event.sprite !== "" && !event.through) return false;
    if (/hiddenitem/i.test(event.event.name)) return false;
    for (let w = 0; w < event.width; w++) for (let h = 0; h < event.height; h++) {
      if (this.tileAllows(event.x + w, event.y - h, 0, true)) return true;
    }
    return false;
  }

  private seesPlayer(event: EventActor, distance: number, clear: boolean): boolean {
    const { x, y } = this.player;
    const d = event.direction;
    const across = d === 2 || d === 8 ? x >= event.x && x < event.x + event.width : y > event.y - event.height && y <= event.y;
    if (!across) return false;
    const gap = d === 2 ? y - event.y : d === 8 ? event.y - event.height + 1 - y : d === 4 ? event.x - x : x - event.x - event.width + 1;
    if (gap < 1 || gap > distance) return false;
    if (!clear) return true;
    const px = d === 2 || d === 8 ? x : event.x, py = d === 2 || d === 8 ? event.y : y;
    for (let i = 0; i < gap - 1; i++) if (!this.canGo(event, px + DX[d] * i, py + DY[d] * i, d)) return false;
    return true;
  }

  /** Trainers, guards and shop counters react from a distance, which goes in the event's name. */
  private inRange(event: EventActor): boolean {
    if (event.sight !== null) return this.seesPlayer(event, event.sight, true);
    if (event.counter !== null) return this.seesPlayer(event, event.counter, false);
    return false;
  }

  private startHere(triggers: number[]): boolean {
    let started = false;
    for (const event of this.events) {
      if (!triggers.includes(event.trigger) || !event.covers(this.player.x, this.player.y) || event.moving && event.lift || !this.stoodOn(event)) continue;
      event.start();
      started ||= event.starting;
    }
    return started;
  }

  private startAhead(triggers: number[], touch: boolean): boolean {
    const { direction } = this.player;
    let x = this.player.x + DX[direction], y = this.player.y + DY[direction];
    const at = () => {
      let started = false;
      for (const event of this.events) {
        if (!triggers.includes(event.trigger) || !event.covers(x, y) || this.stoodOn(event)) continue;
        if (touch && (event.sight !== null || event.counter !== null) && !this.inRange(event)) continue;
        event.start();
        started ||= event.starting;
      }
      return started;
    };
    if (at()) return true;
    if (touch || !this.inside(x, y) || !this.isCounter(x, y)) return false;
    x += DX[direction];
    y += DY[direction];
    return at();
  }

  /** The A button. */
  act() {
    if (this.loading) return;
    if (this.ui) { if (this.ui.kind === "message") this.answer(); else if (this.ui.kind === "choice") this.answer(this.picked); return; }
    if (this.main.running || this.player.moving || this.player.forced) return;
    if (this.startHere([0]) || this.startAhead([0, 2], false)) return;
    const x = this.player.x + DX[this.player.direction], y = this.player.y + DY[this.player.direction];
    if (!this.surfing && this.inside(x, y) && WATER.has(this.terrainAt(x, y)) && !this.canGo(this.player, this.player.x, this.player.y, this.player.direction)) {
      this.ask({ kind: "choice", text: "Surf on the water?", options: ["Surf", "Stay here"], cancel: 1 }, (answer) => {
        if (answer !== 0) return;
        this.surfing = true;
        this.player.glide(x, y, 0.4);
      });
    }
  }

  /** What the player is holding down. 0 for nothing. */
  hold(direction: Direction | 0, running = false) {
    if (direction !== this.held) {
      this.heldFor = 0;
      if (this.ui?.kind === "choice" && (direction === 2 || direction === 8)) {
        const rows = this.ui.options.length + (this.ui.cancel === this.ui.options.length ? 1 : 0);
        this.picked = (this.picked + (direction === 2 ? 1 : rows - 1)) % rows;
        this.version++;
      }
    }
    this.held = direction;
    this.running = running;
  }

  /** Give up on the event that is running, for one that never ends. */
  stopEvent() {
    const event = this.runningEvent === null ? null : this.eventActor(this.runningEvent);
    this.main.stop();
    this.ui = null;
    this.reply = null;
    this.player.forced = null;
    if (event) { event.erased = true; event.locked = false; this.refreshEvent(event); }
    this.stuckOn.count = 0;
    this.version++;
  }

  finished(eventId: number) {
    const event = this.eventActor(eventId);
    if (event) event.locked = false;
  }

  // Time

  /** Move on by this many seconds. */
  update(seconds: number) {
    let left = Math.min(seconds, 0.25);
    while (left > 1e-9) {
      const step = Math.min(left, 1 / 60);
      left -= step;
      if (!this.map || this.loading) return;
      this.tick(step);
    }
  }

  private tick(seconds: number) {
    if (this.needRefresh) {
      this.needRefresh = false;
      this.events.forEach((event) => this.refreshEvent(event));
    }
    this.startCommon();
    this.main.update(seconds);
    if (this.loading) return;
    if (!this.main.running) this.startWaiting();
    if (this.loading) return;
    for (const [id, interpreter] of this.commonParallel) {
      const common = this.commonEvent(id)!;
      if (!interpreter.running) interpreter.setup(common.list, 0);
      interpreter.update(seconds);
      if (this.loading) return;
    }
    const map = this.map;
    for (const event of this.events) {
      this.updateEvent(event, seconds);
      if (this.loading || this.map !== map) return;
    }
    this.updatePlayer(seconds);
  }

  private startCommon() {
    for (const common of this.setup.commonEvents ?? []) {
      if (!common || common.trigger !== 2) continue;
      const on = this.switchIsOn(common.switch_id, 0);
      if (on && !this.commonParallel.has(common.id)) this.commonParallel.set(common.id, new Interpreter(this, false));
      else if (!on) this.commonParallel.delete(common.id);
    }
  }

  private startWaiting() {
    if (this.busy) return;
    const auto = (key: string, name: string, eventId?: number) => {
      this.stuckOn = this.stuckOn.key === key ? { key, count: this.stuckOn.count + 1 } : { key, count: 1 };
      if (this.stuckOn.count === 30) {
        this.note(`${name} is set to Autorun and never turns itself off, so the player can never move.`, true, eventId);
      }
    };
    for (const event of this.events) {
      if (event.trigger === 3) event.start();
      if (!event.starting) continue;
      event.starting = false;
      if (event.trigger === 3) auto(`event ${event.event.id}`, `“${event.event.name}”`, event.event.id);
      if (event.trigger < 3 && !event.locked) {
        // Turn to face the player.
        const dx = this.player.x - event.x, dy = this.player.y - event.y;
        if (dx || dy) event.turn(Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? 4 : 6) : dy < 0 ? 8 : 2);
        event.locked = true;
      }
      this.main.setup(event.list, event.event.id);
      this.main.update(0);
      return;
    }
    for (const common of this.setup.commonEvents ?? []) {
      if (common?.trigger !== 1 || !this.switchIsOn(common.switch_id, 0) || common.list.length < 2) continue;
      auto(`common ${common.id}`, `Common event ${common.id} “${common.name}”`);
      this.main.setup(common.list, 0);
      this.main.update(0);
      return;
    }
  }

  private updateEvent(event: EventActor, seconds: number) {
    if (!event.page) return;
    if (event.moving || event.stepAnimation || event.alert) this.version++;
    const arrived = event.advance(seconds);
    if (event.parallel) {
      if (!event.parallel.running) event.parallel.setup(event.list, event.event.id);
      event.parallel.update(seconds);
      if (this.loading) return;
    }
    if (event.trigger === 2 && !this.main.running && !this.busy) {
      if (event.covers(this.player.x, this.player.y) && !event.moving && this.stoodOn(event)) event.start();
      else if (arrived && this.inRange(event) && !this.stoodOn(event)) event.start();
    }
    if (event.wait > 0) { event.wait -= seconds; return; }
    if (event.moving) return;
    if (event.forced) { this.follow(event, true); return; }
    if (event.locked || event.starting || this.main.running || this.busy || event.rested < restTime(event.frequency)) return;
    if (event.moveType === 3) this.follow(event, false);
    else if (event.moveType === 1) {
      const roll = this.random() * 6;
      if (roll < 4) this.step(event, ([2, 4, 6, 8] as const)[Math.floor(roll)]);
      else if (roll < 5) this.step(event, event.direction);
      event.rested = 0;
    } else if (event.moveType === 2) {
      const dx = this.player.x - event.x, dy = this.player.y - event.y;
      const near = Math.abs(dx) + Math.abs(dy) < 20;
      if (near && this.random() < 0.7) this.step(event, this.toward(event));
      else this.step(event, ([2, 4, 6, 8] as const)[Math.floor(this.random() * 4)]);
      event.rested = 0;
    }
  }

  private toward(actor: Actor): Direction {
    const dx = this.player.x - actor.x, dy = this.player.y - actor.y;
    return Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? 4 : 6) : dy < 0 ? 8 : 2;
  }

  /** One step, if the way is clear. An event walking into the player can set itself off. */
  private step(actor: Actor, direction: Direction, turn = true): boolean {
    if (turn) actor.turn(direction);
    this.version++;
    if (this.canStep(actor, direction)) {
      const x = actor.x + DX[direction], y = actor.y + DY[direction];
      if (actor === this.player && !this.inside(x, y)) return this.crossEdge(x, y, direction);
      actor.glide(x, y);
      return true;
    }
    if (actor instanceof EventActor && actor.trigger === 2 && !this.main.running && !this.stoodOn(actor)
      && this.player.covers(actor.x + DX[direction], actor.y + DY[direction])) actor.start();
    return false;
  }

  private follow(actor: Actor, forced: boolean) {
    const state = forced ? actor.forced : actor.route;
    if (!state) return;
    const { route } = state;
    for (let guard = 0; guard < 100; guard++) {
      const command = route.list[state.index];
      if (!command || command.code === 0) {
        if (route.repeat && route.list.length > 1 && state.index > 0) { state.index = 0; continue; }
        if (forced) actor.forced = null;
        actor.rested = 0;
        return;
      }
      const { code } = command;
      if (code <= 14) {
        const done = this.moveBy(actor, command);
        if (done || route.skippable) state.index++;
        if (!done && !route.skippable && forced && this.blockedFor(actor)) return;
        return;
      }
      state.index++;
      if (code <= 26) { this.pause(actor, command); return; }
      this.change(actor, command);
      if (forced ? actor.forced !== state : actor.route !== state) return;
    }
  }

  private readonly blocked = new WeakMap<Actor, { at: string; count: number }>();
  /** A route that waits for a way that never opens holds up its event for good. Say so once. */
  private blockedFor(actor: Actor): boolean {
    const at = `${actor.x},${actor.y}`;
    const last = this.blocked.get(actor);
    const count = last?.at === at ? last.count + 1 : 1;
    this.blocked.set(actor, { at, count });
    if (count === 180) {
      const id = actor instanceof EventActor ? actor.event.id : this.runningEvent ?? undefined;
      this.note(`${actor instanceof EventActor ? `“${actor.event.name}”` : "The player"} is told to walk but something is in the way at ${at}, so the event cannot carry on.`, true, id);
    }
    return true;
  }

  private moveBy(actor: Actor, command: MoveCommand): boolean {
    const slide = (dx: number, dy: number, first: Direction, second: Direction) => {
      actor.turn(dx < 0 ? 4 : 6);
      if (!this.canGo(actor, actor.x, actor.y, first) || !this.canGo(actor, actor.x + DX[first], actor.y + DY[first], second)) return false;
      actor.glide(actor.x + dx, actor.y + dy);
      return true;
    };
    switch (command.code) {
      case 1: return this.step(actor, 2);
      case 2: return this.step(actor, 4);
      case 3: return this.step(actor, 6);
      case 4: return this.step(actor, 8);
      case 5: return slide(-1, 1, 2, 4);
      case 6: return slide(1, 1, 2, 6);
      case 7: return slide(-1, -1, 4, 8);
      case 8: return slide(1, -1, 6, 8);
      case 9: return this.step(actor, ([2, 4, 6, 8] as const)[Math.floor(this.random() * 4)]);
      case 10: {
        const first = this.toward(actor);
        if (this.step(actor, first)) return true;
        // With that way blocked, the game tries the other one.
        const dx = this.player.x - actor.x, dy = this.player.y - actor.y;
        if (first === 4 || first === 6 ? !dy : !dx) return false;
        return this.step(actor, first === 4 || first === 6 ? (dy < 0 ? 8 : 2) : dx < 0 ? 4 : 6);
      }
      case 11: return this.step(actor, opposite(this.toward(actor)));
      case 12: return this.step(actor, actor.direction);
      case 13: return this.step(actor, opposite(actor.direction), false);
      default: {
        const [dx, dy] = command.parameters.map(Number);
        const x = actor.x + (dx || 0), y = actor.y + (dy || 0);
        if (Math.abs(dx) > Math.abs(dy)) actor.turn(dx < 0 ? 4 : 6);
        else if (dy) actor.turn(dy < 0 ? 8 : 2);
        if ((dx || dy) && !actor.through && !(this.inside(x, y) && this.tileAllows(x, y, 0, actor === this.player))) return false;
        actor.glide(x, y, 0.6);
        return true;
      }
    }
  }

  private pause(actor: Actor, { code, parameters }: MoveCommand) {
    this.version++;
    const quarter = (turn: 1 | -1 | 2) => {
      const ring = [2, 4, 8, 6];
      actor.turn(ring[(ring.indexOf(actor.direction) + turn + 4) % 4]);
    };
    switch (code) {
      case 15: actor.wait = Number(parameters[0]) / 20; break;
      case 16: actor.turn(2); break;
      case 17: actor.turn(4); break;
      case 18: actor.turn(6); break;
      case 19: actor.turn(8); break;
      case 20: quarter(1); break;
      case 21: quarter(-1); break;
      case 22: quarter(2); break;
      case 23: quarter(this.random() < 0.5 ? 1 : -1); break;
      case 24: actor.turn([2, 4, 6, 8][Math.floor(this.random() * 4)]); break;
      case 25: actor.turn(this.toward(actor)); break;
      case 26: actor.turn(opposite(this.toward(actor))); break;
    }
    // Between turns an event rests as it does between steps.
    actor.rested = 0;
  }

  private change(actor: Actor, { code, parameters: p }: MoveCommand) {
    this.version++;
    switch (code) {
      case 27: this.setSwitch(Number(p[0]), true); break;
      case 28: this.setSwitch(Number(p[0]), false); break;
      case 29: actor.speed = Number(p[0]); break;
      case 30: actor.frequency = Number(p[0]); break;
      case 31: actor.walkAnimation = true; break;
      case 32: actor.walkAnimation = false; break;
      case 33: actor.stepAnimation = true; break;
      case 34: actor.stepAnimation = false; break;
      case 35: actor.directionFixed = true; break;
      case 36: actor.directionFixed = false; break;
      case 37: actor.through = true; break;
      case 38: actor.through = false; break;
      case 39: actor.onTop = true; break;
      case 40: actor.onTop = false; break;
      case 41:
        actor.tileId = 0;
        actor.sprite = String(p[0] ?? "");
        if ([2, 4, 6, 8].includes(Number(p[2]))) actor.direction = Number(p[2]) as Direction;
        actor.pattern = actor.basePattern = Number(p[3]) || 0;
        break;
      case 42: actor.opacity = Number(p[0]); break;
      case 44: this.sound("se", p[0]); break;
      case 45: {
        const id = actor instanceof EventActor ? actor.event.id : 0;
        for (const statement of splitScript(String(p[0] ?? ""))) {
          try {
            runStatement(statement, this.scriptHost(this.map.id, id));
          } catch (cause) {
            if (!(cause instanceof UnknownScript || cause instanceof NeedsPlayer)) throw cause;
            this.note(`Skipped a script in a move route: ${statement.split("\n")[0]}`, false, id);
          }
        }
      }
    }
  }

  private crossEdge(x: number, y: number, direction: Direction): boolean {
    const next = this.across(x, y);
    if (!next) return false;
    const from = this.map;
    // Stand on the last tile as the next map sees it, and walk in from there.
    this.arrive(next.map, x - next.x - DX[direction], y - next.y - DY[direction]);
    // The map just left is already loaded, so there is no gap behind the player.
    this.neighbours = [{ map: from, x: -next.x, y: -next.y, events: from.events.map((event) => new EventActor(event)) }];
    this.neighbours[0].events.forEach((event) => this.choosePage(event, from.id));
    this.player.glide(x - next.x, y - next.y);
    return true;
  }

  private updatePlayer(seconds: number) {
    const { player } = this;
    if (player.moving || player.stepAnimation || player.alert) this.version++;
    const arrived = player.advance(seconds);
    if (arrived) { this.steps++; this.version++; this.stuckOn.count = 0; }
    const free = !this.main.running && !this.busy && !player.forced;
    if (arrived && free) {
      let started = false;
      for (const event of this.events) {
        if (event.trigger !== 2 || !this.inRange(event) || this.stoodOn(event)) continue;
        event.start();
        started ||= event.starting;
      }
      if (this.startHere([1, 2]) || started) { this.sliding = false; return; }
      if (this.meetWild()) return;
    }
    if (player.wait > 0) { player.wait -= seconds; return; }
    if (player.moving) return;
    if (player.forced) { this.follow(player, true); return; }
    if (!free || this.events.some((event) => event.starting)) { this.sliding = false; return; }
    player.speed = 3;
    if (this.surfing) player.speed = 4;
    // Ice carries the player on until something is in the way.
    if (arrived && this.terrainAt(player.x, player.y) === ICE && !this.ghost) {
      player.speed = 4;
      this.sliding = this.step(player, player.direction);
      if (this.sliding) return;
    }
    if (!this.held) { this.walked = false; this.heldFor = 0; this.settle(); return; }
    // A tap turns on the spot. Holding, or already facing that way, walks.
    this.heldFor += seconds;
    if (this.held !== player.direction && !arrived && !this.walked) { player.turn(this.held); this.heldFor = 0; this.walked = true; this.version++; return; }
    if (!arrived && this.walked && this.heldFor < 0.075) return;
    this.walked = true;
    if (this.running && !this.surfing) player.speed = 4;
    const sprite = this.running && this.setup.playerRunSprite ? this.setup.playerRunSprite : this.setup.playerSprite ?? "";
    if (player.sprite === (this.setup.playerSprite ?? "") || player.sprite === this.setup.playerRunSprite) player.sprite = sprite;
    this.walk(this.held);
  }

  private meetWild(): boolean {
    const { player, map } = this;
    const tables = this.setup.encounters?.get(map.id);
    const terrain = this.terrainAt(player.x, player.y);
    if (!tables || !this.wild || this.ghost || terrain === ICE) return false;
    const met = this.wildSteps.take(tables, terrain, this.surfing, this.setup.hour?.() ?? new Date().getHours(), this.random);
    if (!met) return false;
    const [species] = met.species.split("_");
    const name = species.charAt(0) + species.slice(1).toLowerCase();
    this.sliding = false;
    this.ask({ kind: "message", text: `A wild ${name} appeared! Level ${met.level}.`, picture: `Pokemon/Front/${met.species}` }, () => {});
    return true;
  }

  private walk(direction: Direction) {
    const { player } = this;
    player.turn(direction);
    const x = player.x + DX[direction], y = player.y + DY[direction];
    if (this.canStep(player, direction)) {
      if (this.inside(x, y) && this.terrainAt(x, y) === LEDGE && !this.ghost) {
        const fx = x + DX[direction], fy = y + DY[direction];
        if (this.inside(fx, fy) && this.tileAllows(fx, fy, 0, true)) { player.glide(fx, fy, 0.6); this.version++; }
        return;
      }
      const ashore = this.surfing && this.inside(x, y) && !WATER.has(this.terrainAt(x, y));
      this.step(player, direction);
      if (ashore) this.surfing = false;
      return;
    }
    if (this.startAhead([1, 2], true)) return;
    this.version++;
  }

  /** Change to the sprite for standing still. */
  private settle() {
    if (this.setup.playerRunSprite && this.player.sprite === this.setup.playerRunSprite) {
      this.player.sprite = this.setup.playerSprite ?? "";
      this.version++;
    }
  }
}

function tilesAt(map: WalkMap, x: number, y: number): number[] {
  const size = map.width * map.height;
  const at = y * map.width + x;
  return [map.tiles[2 * size + at] ?? 0, map.tiles[size + at] ?? 0, map.tiles[at] ?? 0];
}

/** Where a connection touches a map: an edge and how far along, or older files' plain x and y. */
function edgePoint(map: WalkMap, side: string, offset: number): { x: number; y: number } {
  switch (side) {
    case "N": return { x: offset, y: 0 };
    case "S": return { x: offset, y: map.height };
    case "W": return { x: 0, y: offset };
    case "E": return { x: map.width, y: offset };
    default: return { x: parseInt(side, 10) || 0, y: offset };
  }
}
