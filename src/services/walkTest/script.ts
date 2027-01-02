/**
 * A small, safe reader for the Ruby that Essentials projects put in events. It covers the
 * everyday calls (switches, variables, messages, items, battles) and nothing else: anything
 * it does not know throws UnknownScript, so the walk test can say so instead of guessing.
 */

export class UnknownScript extends Error {}

export type Question =
  | { kind: "message"; text: string }
  | { kind: "choice"; text: string; options: string[] };

/** Thrown when the script needs the player. Run it again with the answer added to `answers`. */
export class NeedsPlayer extends Error {
  readonly question: Question;
  constructor(question: Question) { super("needs the player"); this.question = question; }
}

export interface ScriptHost {
  mapId: number;
  eventId: number;
  getSwitch(id: number): boolean;
  setSwitch(id: number, value: boolean): void;
  getVariable(id: number): unknown;
  setVariable(id: number, value: unknown): void;
  getSelfSwitch(map: number, event: number, name: string): boolean;
  setSelfSwitch(map: number, event: number, name: string, value: boolean): void;
  getTempSwitch(event: number, name: string): boolean;
  setTempSwitch(event: number, name: string, value: boolean): void;
  character(id: number): { x: number; y: number; direction: number; turn(direction: number): void; erase(): void } | null;
  money(change?: number): number;
  badges: Set<number>;
  noticePlayer(event: number): void;
  text(raw: string): string;
}

type Token = { kind: "num" | "str" | "sym" | "id" | "op" | "end"; text: string; value?: unknown; spaced: boolean };

const OPERATORS = ["===", "<=>", "**", "&&", "||", "==", "!=", ">=", "<=", "+=", "-=", "*=", "::", "=>", "&.",
  "(", ")", "[", "]", ",", ".", "!", "<", ">", "=", "+", "-", "*", "/", "%", "?", ":", ";"];

function tokenize(source: string): Token[] {
  const tokens: Token[] = [];
  let i = 0;
  let spaced = false;
  while (i < source.length) {
    const c = source[i];
    if (c === "\n") { tokens.push({ kind: "op", text: ";", spaced }); i++; continue; }
    if (/\s/.test(c)) { spaced = true; i++; continue; }
    if (c === "#") { while (i < source.length && source[i] !== "\n") i++; continue; }
    const rest = source.slice(i);
    let match: RegExpMatchArray | null;
    if (c === '"' || c === "'") {
      let text = "";
      let j = i + 1;
      while (j < source.length && source[j] !== c) {
        if (source[j] === "\\" && j + 1 < source.length) {
          const next = source[++j];
          // Message codes such as \PN are written \\PN in double quotes.
          text += next === c || next === "\\" ? next : c === '"' && next === "n" ? "\n" : c === '"' && next === "t" ? "\t" : `\\${next}`;
        } else if (c === '"' && source[j] === "#" && source[j + 1] === "{") {
          throw new UnknownScript("interpolation");
        } else text += source[j];
        j++;
      }
      if (j >= source.length) throw new UnknownScript("open string");
      tokens.push({ kind: "str", text, value: text, spaced });
      i = j + 1;
    } else if ((match = rest.match(/^\d[\d_]*(\.\d+)?/))) {
      tokens.push({ kind: "num", text: match[0], value: Number(match[0].replaceAll("_", "")), spaced });
      i += match[0].length;
    } else if ((match = rest.match(/^:([A-Za-z_]\w*)/)) && source[i - 1] !== ":") {
      tokens.push({ kind: "sym", text: match[1], value: match[1], spaced });
      i += match[0].length;
    } else if ((match = rest.match(/^[$@]{0,2}[A-Za-z_]\w*(?:[?!](?!=))?/))) {
      tokens.push({ kind: "id", text: match[0], spaced });
      i += match[0].length;
    } else {
      const op = OPERATORS.find((candidate) => rest.startsWith(candidate));
      if (!op) throw new UnknownScript(c);
      tokens.push({ kind: "op", text: op, spaced });
      i += op.length;
    }
    spaced = false;
  }
  tokens.push({ kind: "end", text: "", spaced: false });
  return tokens;
}

/** Things a value can stand for besides plain Ruby values. */
class Character { readonly id: number; constructor(id: number) { this.id = id; } }
class Named { readonly path: string; constructor(path: string) { this.path = path; } }
type Place = { get(): unknown; set(value: unknown): void };

const truthy = (value: unknown) => value !== false && value !== null && value !== undefined;
const asNumber = (value: unknown): number => {
  if (typeof value !== "number") throw new UnknownScript("not a number");
  return value;
};
/** POTION, GREATBALL and so on, as a person would write them. */
export const readable = (id: unknown) => String(id).replace(/_/g, " ")
  .replace(/\w+/g, (word) => word === word.toUpperCase() ? word[0] + word.slice(1).toLowerCase() : word);

const SCENERY = /^(pbCaveEntrance|pbCaveExit|pbTrainerIntro|pbTrainerEnd|pbSet|pbSEPlay|pbBGMPlay|pbMEPlay|pbBGSPlay|pbBGMStop|pbBGMFade|pbSEStop|pbCommonEvent|pbWait|pbFadeOutIn|pbToneChangeAll|pbShake|pbFlash|pbExclaim|pbSetPokemonCenter|pbDismountBike|follower_move_route|follower_animation|pbHealAll)$/;
/** Calls that open a screen the walk test does not have. */
const SCREENS: Record<string, string> = {
  pbPokeCenterPC: "The storage PC would open here.", pbTrainerPC: "The PC would open here.",
  pbPokemonMart: "The shop would open here.", pbSetPokemonCenter: "", pbShowMap: "The Town Map would open here.",
  pbTrainerName: "The game would ask for the player's name here.", pbChangePlayer: "",
};

class Parser {
  private at = 0;
  private asked = 0;
  private tokens: Token[];
  private host: ScriptHost;
  private answers: readonly unknown[];
  private ignored: (what: string) => void;

  constructor(tokens: Token[], host: ScriptHost, answers: readonly unknown[], ignored: (what: string) => void) {
    this.tokens = tokens;
    this.host = host;
    this.answers = answers;
    this.ignored = ignored;
  }

  private get next() { return this.tokens[this.at]; }
  private is(text: string) { return this.next.kind === "op" && this.next.text === text; }
  private word(text: string) { return this.next.kind === "id" && this.next.text === text; }
  private take(text: string) { if (!this.is(text)) return false; this.at++; return true; }
  private need(text: string) { if (!this.take(text)) throw new UnknownScript(this.next.text); }
  private lines() { while (this.is(";")) this.at++; }

  /** A question already answered gives its answer back; a new one stops the script. */
  private ask(question: Question): unknown {
    if (this.asked < this.answers.length) return this.answers[this.asked++];
    throw new NeedsPlayer(question);
  }

  atEnd() { this.lines(); return this.next.kind === "end"; }

  statement(): unknown {
    this.lines();
    const value = this.either();
    if (this.next.kind !== "end" && !this.is(";")) throw new UnknownScript(this.next.text);
    return value;
  }

  private either(): unknown {
    let left = this.not();
    while (this.word("and") || this.word("or")) {
      const and = this.word("and");
      this.at++;
      const right = this.not();
      left = and ? (truthy(left) ? right : left) : truthy(left) ? left : right;
    }
    return left;
  }

  private not(): unknown {
    if (this.word("not")) { this.at++; return !truthy(this.not()); }
    return this.ternary();
  }

  private ternary(): unknown {
    const test = this.or();
    if (!this.take("?")) return test;
    const yes = this.ternary();
    this.need(":");
    const no = this.ternary();
    return truthy(test) ? yes : no;
  }

  private or(): unknown {
    let left = this.and();
    while (this.take("||")) { const right = this.and(); left = truthy(left) ? left : right; }
    return left;
  }

  private and(): unknown {
    let left = this.compare();
    while (this.take("&&")) { const right = this.compare(); left = truthy(left) ? right : left; }
    return left;
  }

  private compare(): unknown {
    let left = this.sum();
    for (;;) {
      if (this.take("==")) left = left === this.sum();
      else if (this.take("!=")) left = left !== this.sum();
      else if (this.take(">=")) left = asNumber(left) >= asNumber(this.sum());
      else if (this.take("<=")) left = asNumber(left) <= asNumber(this.sum());
      else if (this.take(">")) left = asNumber(left) > asNumber(this.sum());
      else if (this.take("<")) left = asNumber(left) < asNumber(this.sum());
      else return left;
    }
  }

  private sum(): unknown {
    let left = this.product();
    for (;;) {
      if (this.take("+")) {
        const right = this.product();
        left = typeof left === "string" && typeof right === "string" ? left + right : asNumber(left) + asNumber(right);
      } else if (this.take("-")) left = asNumber(left) - asNumber(this.product());
      else return left;
    }
  }

  private product(): unknown {
    let left = this.unary();
    for (;;) {
      if (this.take("*")) left = asNumber(left) * asNumber(this.unary());
      else if (this.take("/")) left = divide(asNumber(left), asNumber(this.unary()));
      else if (this.take("%")) { const b = asNumber(this.unary()); left = modulo(asNumber(left), b); }
      else return left;
    }
  }

  private unary(): unknown {
    if (this.take("!")) return !truthy(this.unary());
    if (this.take("-")) return -asNumber(this.unary());
    return this.postfix();
  }

  private args(): unknown[] {
    const list: unknown[] = [];
    while (!this.is(")")) {
      this.lines();
      list.push(this.ternary());
      this.lines();
      if (!this.take(",")) break;
    }
    this.need(")");
    return list;
  }

  private list(): unknown[] {
    const list: unknown[] = [];
    while (!this.is("]")) { list.push(this.ternary()); if (!this.take(",")) break; }
    this.need("]");
    return list;
  }

  private place(place: Place): unknown {
    if (this.take("=")) { const value = this.ternary(); place.set(value); return value; }
    if (this.take("+=")) { const value = asNumber(place.get()) + asNumber(this.ternary()); place.set(value); return value; }
    if (this.take("-=")) { const value = asNumber(place.get()) - asNumber(this.ternary()); place.set(value); return value; }
    return place.get();
  }

  private postfix(): unknown {
    const token = this.next;
    this.at++;
    let value: unknown;
    if (token.kind === "num" || token.kind === "str" || token.kind === "sym") value = token.value;
    else if (token.kind === "op" && token.text === "(") { value = this.either(); this.need(")"); }
    else if (token.kind === "op" && token.text === "[") value = this.list();
    else if (token.kind === "id") value = this.name(token.text);
    else throw new UnknownScript(token.text);
    for (;;) {
      if (this.is(".") || this.is("&.")) {
        this.at++;
        const member = this.next;
        if (member.kind !== "id") throw new UnknownScript(member.text);
        this.at++;
        const args = this.is("(") && !this.next.spaced ? (this.at++, this.args()) : [];
        value = this.member(value, member.text, args);
      } else if (this.is("::")) {
        this.at++;
        value = new Named(`${value instanceof Named ? value.path : ""}::${this.next.text}`);
        this.at++;
      } else return value;
    }
  }

  private name(name: string): unknown {
    const { host } = this;
    switch (name) {
      case "true": return true;
      case "false": return false;
      case "nil": return null;
      case "@event_id": return host.eventId;
      case "$DEBUG": return true;
      case "get_self": return new Character(host.eventId);
      case "get_player": case "$game_player": return new Character(-1);
      case "$game_switches": {
        this.need("[");
        const id = asNumber(this.list()[0]);
        return this.place({ get: () => host.getSwitch(id), set: (value) => host.setSwitch(id, truthy(value)) });
      }
      case "$game_variables": {
        this.need("[");
        const id = asNumber(this.list()[0]);
        return this.place({ get: () => host.getVariable(id), set: (value) => host.setVariable(id, value) });
      }
      case "$game_self_switches": {
        this.need("[");
        const [key] = this.list();
        if (!Array.isArray(key) || key.length !== 3) throw new UnknownScript(name);
        const [map, event, letter] = [asNumber(key[0]), asNumber(key[1]), String(key[2])];
        return this.place({ get: () => host.getSelfSwitch(map, event, letter), set: (value) => host.setSelfSwitch(map, event, letter, truthy(value)) });
      }
    }
    if (this.is("(") && !this.next.spaced) { this.at++; return this.call(name, this.args()); }
    // `pbSetSelfSwitch 5, "A"` and plain names such as pbTrainerEnd.
    if (/^(pb|ts|set|is|cool|exp)/.test(name)) {
      const args: unknown[] = [];
      if (this.next.spaced && (["num", "str", "sym"].includes(this.next.kind) || this.next.kind === "id" && !["and", "or", "if", "unless"].includes(this.next.text))) {
        do args.push(this.ternary()); while (this.take(","));
      }
      return this.call(name, args);
    }
    if (/^[$A-Z]/.test(name)) return new Named(name);
    throw new UnknownScript(name);
  }

  private yesNo(text: string, yes = "Yes", no = "No"): boolean {
    return this.ask({ kind: "choice", text, options: [yes, no] }) === 0;
  }

  private say(text: string) { this.ask({ kind: "message", text }); }

  private call(name: string, args: unknown[]): unknown {
    const { host } = this;
    switch (name) {
      case "_INTL": case "_MAPINTL": case "_ISPRINTF": {
        const [text, ...values] = name === "_MAPINTL" ? args.slice(1) : args;
        return String(text).replace(/\{(\d+)(:[^}]*)?\}/g, (_, n) => String(values[Number(n) - 1] ?? ""));
      }
      case "pbMessage": case "pbMessageDisplay": {
        if (Array.isArray(args[1])) {
          return this.ask({ kind: "choice", text: host.text(String(args[0])), options: args[1].map(String) });
        }
        this.say(host.text(String(args[0])));
        return 0;
      }
      case "pbConfirmMessage": case "pbConfirmMessageSerious": return this.yesNo(host.text(String(args[0])));
      case "pbSetSelfSwitch":
        host.setSelfSwitch(args[3] === undefined ? host.mapId : asNumber(args[3]), asNumber(args[0]), String(args[1]), truthy(args[2] ?? true));
        return true;
      case "tsOn?": case "isTempSwitchOn?": return host.getTempSwitch(host.eventId, String(args[0]));
      case "tsOff?": case "isTempSwitchOff?": return !host.getTempSwitch(host.eventId, String(args[0]));
      case "setTempSwitchOn": host.setTempSwitch(host.eventId, String(args[0]), true); return true;
      case "setTempSwitchOff": host.setTempSwitch(host.eventId, String(args[0]), false); return true;
      case "isOff?": return !host.getSelfSwitch(host.mapId, host.eventId, String(args[0]));
      // Enough time has always passed in a walk test, as nothing is saved.
      case "cooledDown?": case "cooledDownDays?": case "expired?": case "expiredDays?": return true;
      case "get_character": return new Character(asNumber(args[0]) || host.eventId);
      case "pbNoticePlayer": host.noticePlayer(args[0] instanceof Character ? args[0].id : host.eventId); return true;
      case "pbTurnTowardEvent": {
        const [who, other] = args.map((arg) => arg instanceof Character ? host.character(arg.id) : undefined);
        if (!who || !other) throw new UnknownScript(name);
        const across = other.x - who.x, down = other.y - who.y;
        if (across || down) who.turn(Math.abs(across) > Math.abs(down) ? (across < 0 ? 4 : 6) : down < 0 ? 8 : 2);
        return true;
      }
      case "pbEraseThisEvent": host.character(host.eventId)?.erase(); return true;
      case "pbReceiveItem": case "pbItemBall": case "vRI": case "vFI": {
        const count = typeof args[1] === "number" && args[1] > 1 ? `${args[1]} × ` : "";
        this.say(`Got ${count}${readable(args[0])}.`);
        return true;
      }
      case "pbPickBerry": case "pbBerryPlant": this.say("The game would handle a berry plant here."); return true;
      case "pbAddPokemon": case "pbAddPokemonSilent": case "pbAddToParty": case "pbAddForeignPokemon": case "pbGenerateEgg": {
        this.say(`Got ${readable(args[0])}${typeof args[1] === "number" ? `, level ${args[1]}` : ""}.`);
        return true;
      }
    }
    if (SCREENS[name]) { this.say(SCREENS[name]); return true; }
    if (SCENERY.test(name)) { this.ignored(name); return true; }
    throw new UnknownScript(name);
  }

  private member(target: unknown, name: string, args: unknown[]): unknown {
    const { host } = this;
    if (target instanceof Character) {
      const character = host.character(target.id);
      if (!character) throw new UnknownScript(name);
      switch (name) {
        case "x": return character.x;
        case "y": return character.y;
        case "direction": return character.direction;
        case "id": return target.id;
        case "turn_down": character.turn(2); return true;
        case "turn_left": character.turn(4); return true;
        case "turn_right": character.turn(6); return true;
        case "turn_up": character.turn(8); return true;
        case "erase": character.erase(); return true;
        case "tsOn?": return host.getTempSwitch(target.id, String(args[0]));
        case "tsOff?": return !host.getTempSwitch(target.id, String(args[0]));
        case "setTempSwitchOn": host.setTempSwitch(target.id, String(args[0]), true); return true;
        case "setTempSwitchOff": host.setTempSwitch(target.id, String(args[0]), false); return true;
      }
      throw new UnknownScript(name);
    }
    if (target instanceof Named) {
      const path = target.path;
      if (path === "$game_map" && name === "map_id") return host.mapId;
      if (path === "$game_map" && (name === "need_refresh" || name === "refresh")) { if (this.take("=")) this.ternary(); return true; }
      if ((path === "$player" || path === "$Trainer") && name === "money") {
        return this.place({ get: () => host.money(), set: (value) => { host.money(asNumber(value) - host.money()); } });
      }
      if ((path === "$player" || path === "$Trainer") && name === "name") return "Player";
      if ((path === "$player" || path === "$Trainer") && name === "badge_count") return host.badges.size;
      if ((path === "$player" || path === "$Trainer") && name === "badges" && this.take("[")) {
        const id = asNumber(this.list()[0]);
        return this.place({ get: () => host.badges.has(id), set: (value) => { if (truthy(value)) host.badges.add(id); else host.badges.delete(id); } });
      }
      if (path === "GameData::Species" && name === "play_cry") return true;
      if (path === "PBDayNight") {
        if (/^is(Day|Morning|Afternoon)\?/.test(name)) return name === "isDay?";
        if (/^is(Night|Evening)\?/.test(name)) return false;
      }
      if (path === "TrainerBattle" && (name === "start" || name === "start_core")) {
        const who = args.filter((arg) => typeof arg === "string").map(readable).join(" ");
        return this.yesNo(`Battle: ${who}`, "Win", "Lose");
      }
      if (path === "WildBattle" && name === "start") {
        return this.yesNo(`Wild battle: ${readable(args[0])}${typeof args[1] === "number" ? `, level ${args[1]}` : ""}`, "Win", "Lose");
      }
      if (path === "$bag" && /^(has\?|quantity|pbHasItem\?)$/.test(name) && name !== "quantity") {
        return this.yesNo(`Does the player have ${readable(args[0])}?`);
      }
      if (path === "$bag" && /^(add|remove)$/.test(name)) {
        this.say(`${name === "add" ? "Got" : "Lost"} ${readable(args[0])}.`);
        return true;
      }
      return new Named(`${path}.${name}`);
    }
    if (name === "to_i" && typeof target === "number") return Math.trunc(target);
    if (name === "to_s") return String(target);
    if (name === "nil?") return target === null || target === undefined;
    throw new UnknownScript(name);
  }
}

const divide = (a: number, b: number) => {
  if (b === 0) throw new UnknownScript("divided by zero");
  return Number.isInteger(a) && Number.isInteger(b) ? Math.floor(a / b) : a / b;
};
const modulo = (a: number, b: number) => {
  if (b === 0) throw new UnknownScript("divided by zero");
  return ((a % b) + b) % b;
};

const refuseNamed = (value: unknown) => {
  if (value instanceof Named) throw new UnknownScript(value.path);
  return value;
};

/** The answer to a condition. Throws UnknownScript or NeedsPlayer. */
export function readCondition(source: string, host: ScriptHost, answers: readonly unknown[] = [], ignored: (what: string) => void = () => {}): boolean {
  const parser = new Parser(tokenize(source), host, answers, ignored);
  const value = refuseNamed(parser.statement());
  if (!parser.atEnd()) throw new UnknownScript("more than one line");
  return truthy(value);
}

/** Split a script into statements, so that one unknown line does not stop the ones after it. */
export function splitScript(source: string): string[] {
  // Blocks only make sense whole.
  if (/(^|\s)(if|unless|case|while|until|def|class|begin|do|loop|for)(\s|$)/m.test(source.replace(/"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'/g, '""'))) return [source];
  const out: string[] = [];
  let current = "";
  let depth = 0;
  let quote = "";
  for (let i = 0; i < source.length; i++) {
    const c = source[i];
    if (quote) {
      current += c;
      if (c === "\\") current += source[++i] ?? "";
      else if (c === quote) quote = "";
      continue;
    }
    if (c === '"' || c === "'") quote = c;
    if ("([{".includes(c)) depth++;
    if (")]}".includes(c)) depth--;
    const unfinished = /[,.+\-*/=(&|]\s*$/.test(current);
    if ((c === "\n" && depth <= 0 && !unfinished) || (c === ";" && depth <= 0)) { out.push(current); current = ""; } else current += c;
  }
  out.push(current);
  return out.map((part) => part.trim()).filter((part) => part && !part.startsWith("#"));
}

export function runStatement(source: string, host: ScriptHost, answers: readonly unknown[] = [], ignored: (what: string) => void = () => {}): void {
  const parser = new Parser(tokenize(source), host, answers, ignored);
  refuseNamed(parser.statement());
  if (!parser.atEnd()) throw new UnknownScript("more than one statement");
}

const COLOURED = /\\c\[\d+\]/gi;
/** Message text as the player reads it, without the codes that only change how it looks. */
export function plainText(raw: string, variable: (id: number) => unknown): string {
  return raw
    .replace(/\\\\/g, "\\")
    .replace(/\\v\[(\d+)\]/gi, (_, id) => String(variable(Number(id)) ?? 0))
    .replace(/\\pn/gi, "Player").replace(/\\pm/gi, "$3000")
    .replace(COLOURED, "")
    .replace(/\\(?:sign|w|f|ff|ch|wt|wtnp|se|me|l|ts|cl|op|xn|dxn|pg|pog|i|m)\[[^\]]*\]/gi, "")
    .replace(/\\n/g, "\n")
    .replace(/\\(?:wm|wu|wd|cn|pt|g|b|r|jn|[.|!^1])/gi, "")
    .replace(/<\/?(?:b|i|u|s|ac|al|ar|c\d?|fs|fn|o|outln2?|r|icon|img|pg|pog)(?:=[^>]*)?>/gi, "")
    .replace(/<br>/gi, "\n")
    .replace(/[ \t]+/g, " ").trim();
}
