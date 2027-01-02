/**
 * What an ability or item does, for ones the game's scripts know nothing about.
 * It is kept as a plugin: some Ruby that never changes, then a line for each.
 */
import { invoke } from "./tauriApi";

export type Effect =
  | { kind: "like"; id: string }
  /** Moves of a type do half as much again, always or only on low HP. */
  | { kind: "boosts"; type: string; low: boolean }
  /** Moves of a type heal it instead of hurting it. */
  | { kind: "absorbs"; type: string }
  | { kind: "heals"; amount: number };
export interface Effects { abilities: Map<string, Effect>; items: Map<string, Effect>; font: readonly string[] }

const SCRIPT = `# Made by Essentials Studio Mobile, from what you choose in the app.
# It rewrites this file, so put your own code in another one.
module StudioEffects
  LIKE = { :ability => {}, :item => {} }

  # Everywhere the game keeps code for an ability or item. These have moved between versions.
  def self.tables(kind)
    hash = (kind == :ability) ? AbilityHandlerHash : ItemHandlerHash
    places = ["Battle::AbilityEffects", "Battle::ItemEffects", "BattleHandlers", "ItemHandlers",
              "Battle::PokeBallEffects", "BallHandlers", "Battle::AI::Handlers"]
    places.map { |name|
      place = name.split("::").inject(Object) { |from, part| from && from.const_defined?(part, false) ? from.const_get(part) : nil }
      place ? place.constants.map { |one| place.const_get(one) } : []
    }.flatten.select { |one| one.is_a?(hash) }
  end

  def self.table(*names)
    names.each do |place, name|
      found = place.split("::").inject(Object) { |from, part| from && from.const_defined?(part, false) ? from.const_get(part) : nil }
      return found.const_get(name) if found && found.const_defined?(name)
    end
    return nil
  end

  # Only what is there under its own name. The rest goes by an item's flags, which the new one
  # has too, and asking for it this early would stop the game as its data is not loaded yet.
  def self.copy(kind, id, old)
    LIKE[kind][id] = old
    tables(kind).each do |one|
      code = one.instance_variable_get(:@hash)[old]
      one.add(id, code) if code
    end
  end

  def self.ability_like(id, old)
    copy(:ability, id, old)
  end

  def self.item_like(id, old)
    copy(:item, id, old)
  end

  def self.ability_boosts(id, boosted, low = false)
    table(["Battle::AbilityEffects", :DamageCalcFromUser], ["BattleHandlers", :DamageCalcUserAbility]).add(id,
      proc { |ability, user, target, move, mults, power, type|
        mults[:attack_multiplier] *= 1.5 if type == boosted && (!low || user.hp <= user.totalhp / 3)
      })
  end

  def self.ability_absorbs(id, absorbed)
    table(["Battle::AbilityEffects", :MoveImmunity], ["BattleHandlers", :MoveImmunityTargetAbility]).add(id,
      proc { |ability, user, target, move, type, battle, show_message|
        if target.respond_to?(:pbMoveImmunityHealingAbility)
          next target.pbMoveImmunityHealingAbility(user, move, type, absorbed, show_message)
        end
        next pbBattleMoveImmunityHealAbility(user, target, move, type, absorbed, battle)
      })
  end

  def self.item_heals(id, amount)
    # v20 added how many are used, in the middle.
    ItemHandlers::UseOnPokemon.add(id, proc { |*args| next pbHPItem(args[-2], amount, args[-1]) })
    ItemHandlers::CanUseInBattle.copy(:POTION, id)
    ItemHandlers::BattleUseOnPokemon.add(id, proc { |item, pokemon, battler, choices, scene|
      pbBattleHPItem(pokemon, battler, amount, scene)
    })
  end

  def self.font(*names)
    MessageConfig.send(:remove_const, :FONT_NAME)
    MessageConfig.const_set(:FONT_NAME, names)
    MessageConfig.pbSetSystemFontName(names)
  end

  # Some of the game's own scripts ask for an ability or item by name instead.
  module Battler
    def hasActiveAbility?(check, *args)
      return true if super
      old = LIKE[:ability][@ability_id]
      return !!old && [check].flatten.include?(old) && super(@ability_id, *args)
    end

    def hasActiveItem?(check, *args)
      return true if super
      old = LIKE[:item][@item_id]
      return !!old && [check].flatten.include?(old) && super(@item_id, *args)
    end
  end
  (defined?(Battle::Battler) ? Battle::Battler : PokeBattle_Battler).prepend(Battler)
end
`;

const sym = (id: string) => `:${id}`;
const line = (what: "ability" | "item", id: string, effect: Effect) =>
  `StudioEffects.${what}_${effect.kind}(${[sym(id), ...(effect.kind === "like" ? [sym(effect.id)]
    : effect.kind === "heals" ? [effect.amount]
      : effect.kind === "boosts" ? [sym(effect.type), ...(effect.low ? ["true"] : [])] : [sym(effect.type)])].join(", ")})`;

/** A line with something missing would stop the whole game from starting. */
const isWhole = ([id, effect]: [string, Effect]) => [id, effect.kind === "like" ? effect.id : effect.kind === "heals" ? "A" : effect.type].every((one) => /^[A-Za-z_]\w*$/.test(one)) && (effect.kind !== "heals" || effect.amount > 0);

export function writeScript({ abilities, items, font }: Effects): string {
  return [SCRIPT,
    ...[...abilities].filter(isWhole).map(([id, effect]) => line("ability", id, effect)),
    ...[...items].filter(isWhole).map(([id, effect]) => line("item", id, effect)),
    ...(font.length ? [`StudioEffects.font(${font.map((name) => JSON.stringify(name).replaceAll("#", "\\#")).join(", ")})`] : []), ""].join("\n");
}

export function readScript(text: string): Effects {
  const found: Effects = { abilities: new Map(), items: new Map(), font: [] };
  for (const row of text.split(/\r?\n/)) {
    const call = row.match(/^StudioEffects\.(?:(ability|item)_(like|boosts|absorbs|heals)|font)\((.*)\)\s*$/);
    if (!call) continue;
    if (!call[1]) { try { found.font = JSON.parse(`[${call[3].replaceAll("\\#", "#")}]`) as string[]; } catch { /* Written by hand. */ } continue; }
    const [id, what = "", low] = call[3].split(",").map((part) => part.trim().replace(/^:/, ""));
    const effect: Effect = call[2] === "like" ? { kind: "like", id: what } : call[2] === "heals" ? { kind: "heals", amount: Number(what) || 0 }
      : call[2] === "boosts" ? { kind: "boosts", type: what, low: low === "true" } : { kind: "absorbs", type: what };
    (call[1] === "ability" ? found.abilities : found.items).set(id, effect);
  }
  return found;
}

export const loadEffects = async (projectPath: string) => readScript(await invoke<string>("read_effects", { projectPath }));

/** Changes part of it. Nothing is written when it comes out the same, so a game without any stays without the plugin. */
export async function changeEffects(projectPath: string, change: (now: Effects) => Partial<Effects>): Promise<void> {
  const before = await invoke<string>("read_effects", { projectPath }), now = readScript(before);
  const empty = writeScript({ abilities: new Map(), items: new Map(), font: [] }), next = writeScript({ ...now, ...change(now) });
  if (next !== before && (before || next !== empty)) await invoke("write_effects", { projectPath, script: next });
}

const swap = (effects: Map<string, Effect>, from: string, to: string, part: "like" | "type") => new Map([...effects].map(([id, effect]): [string, Effect] => [
  part === "like" && id === from ? to : id,
  part === "like" && effect.kind === "like" && effect.id === from ? { ...effect, id: to } : part === "type" && "type" in effect && effect.type === from ? { ...effect, type: to } : effect,
]));
/** Follows an ability, item or type that has been given another ID. */
export const renameInEffects = (projectPath: string, kind: string, from: string, to: string) => kind === "ability" || kind === "item" || kind === "type"
  ? changeEffects(projectPath, (now) => kind === "ability" ? { abilities: swap(now.abilities, from, to, "like") }
    : kind === "item" ? { items: swap(now.items, from, to, "like") } : { abilities: swap(now.abilities, from, to, "type") })
  : Promise.resolve();

/** Entries of the abilities or items list with what each does, and back again. */
export const withEffects = <T extends { id: string; effect?: Effect }>(entries: T[], effects: ReadonlyMap<string, Effect>): T[] =>
  entries.map((entry) => effects.has(entry.id) ? { ...entry, effect: effects.get(entry.id) } : entry);
export const effectsOf = (entries: readonly { id: string; effect?: Effect }[]) =>
  new Map(entries.flatMap(({ id, effect }): [string, Effect][] => effect ? [[id, effect]] : []));

export interface FontFile { file: string; names: string[] }
export const listFonts = (projectPath: string) => invoke<FontFile[]>("list_fonts", { projectPath });
