/**
 * Files whose capitals are not the ones the game asks for. Windows does not
 * mind. From v22 the game no longer looks past it anywhere else, so on a phone
 * the picture or sound is missing.
 */
import type { MoveCommand } from "../types";
import type { RpgTileset } from "../types/rpgTypes";
import { parseAnimations, soundsOf, valueOf } from "./battleAnimation";
import type { Asset } from "./assets";
import { pbsBaseName, type PbsFileText } from "./pbsFiles";
import { parsePbsText } from "./pbsText";
import { eachCommandList, type ProjectScan } from "./projectScan";

export interface CapitalsProblem {
  /** The file as it is, from the project's folder. */
  path: string;
  /** What is asked for, without an ending. More than one means nothing can be right for all. */
  wanted: string[];
  /** Its new name, where renaming the file is all it takes. */
  fix?: string;
}
export interface CapitalsSources {
  scan: ProjectScan;
  tilesets: readonly (RpgTileset | null)[];
  pbs: readonly PbsFileText[];
  animations: readonly { text: string }[];
}

const stem = (path: string) => path.replace(/\.\w+$/, "");
const nameOf = (value: unknown) => typeof value === "string" ? value : value && typeof value === "object" && "name" in value ? String(value.name) : "";

/** Every picture and sound that is asked for by its name. */
export function askedFor({ scan, tilesets, pbs, animations }: CapitalsSources): Set<string> {
  const asked = new Set<string>();
  const ask = (folder: string, name: unknown) => { const text = nameOf(name).trim(); if (text) asked.add(`${folder}/${stem(text)}`); };
  const route = (list: readonly MoveCommand[] = []) => {
    for (const { code, parameters: p } of list) {
      if (code === 41) ask("Graphics/Characters", p[0]);
      if (code === 44) ask("Audio/SE", p[0]);
    }
  };
  for (const map of scan.maps) {
    ask("Audio/BGM", map.bgm);
    ask("Audio/BGS", map.bgs);
    for (const page of map.events.flatMap(({ pages }) => pages)) {
      ask("Graphics/Characters", page.graphic.character_name);
      route(page.move_route?.list);
    }
  }
  const sounds: Record<number, string> = { 132: "BGM", 133: "ME", 241: "BGM", 245: "BGS", 249: "ME", 250: "SE" };
  eachCommandList(scan, (list) => {
    for (const { code, parameters: p } of list) {
      if (sounds[code]) ask(`Audio/${sounds[code]}`, p[0]);
      else if (code === 231) ask("Graphics/Pictures", p[1]);
      else if (code === 222) ask("Graphics/Transitions", p[0]);
      else if (code === 204) ask(`Graphics/${["Panoramas", "Fogs", "Battlebacks"][Number(p[0])]}`, p[1]);
      else if (code === 209) route((p[1] as { list?: MoveCommand[] } | undefined)?.list);
    }
  });
  for (const tileset of tilesets) {
    if (!tileset) continue;
    ask("Graphics/Tilesets", tileset.tileset_name);
    for (const name of tileset.autotile_names) ask("Graphics/Autotiles", name);
    ask("Graphics/Panoramas", tileset.panorama_name);
    ask("Graphics/Fogs", tileset.fog_name);
  }
  for (const { filename, text } of pbs) {
    const base = pbsBaseName(filename);
    for (const { fields } of parsePbsText(text).sections) for (const { key, value } of fields) {
      if (base === "town_map" && (key === "Filename" || key === "Image")) ask("Graphics/UI/Town Map", value);
      if (/BGM$/.test(key)) ask("Audio/BGM", value);
      else if (/ME$/.test(key) && /^[A-Z]/.test(key)) ask("Audio/ME", value);
    }
  }
  for (const { text } of animations) {
    let docs;
    try { docs = parseAnimations(text); } catch { continue; }
    for (const doc of docs) {
      for (const { fields } of doc.particles) {
        const graphic = valueOf(fields, "Graphic");
        // Its own file names may have full stops in them, so nothing is taken off.
        if (graphic && !/^(USER|TARGET)/.test(graphic)) asked.add(`Graphics/Battle animations/${graphic}`);
      }
      for (const { name } of soundsOf(doc)) if (name) asked.add(`Audio/SE/Anim/${name}`);
    }
  }
  return asked;
}

/** Folders where files are named after a record, and which records. */
const BY_ID: [RegExp, string][] = [
  [/^Graphics\/Pokemon\/[^/]+$/, "pokemon"], [/^Audio\/SE\/Cries$/, "pokemon"], [/^Graphics\/Characters\/Followers( shiny)?$/, "pokemon"],
  [/^Graphics\/Items$/, "items"], [/^Graphics\/Trainers$/, "trainer_types"],
];

export function findCapitals(assets: readonly Asset[], sources: CapitalsSources): CapitalsProblem[] {
  const byName = new Map<string, string[]>();
  for (const { path } of assets) {
    const key = stem(path).toLowerCase();
    byName.set(key, [...(byName.get(key) ?? []), path]);
  }
  const wanted = new Map<string, Set<string>>();
  for (const name of askedFor(sources)) {
    const files = byName.get(name.toLowerCase());
    if (!files) continue;
    // Even a name that fits is kept, to tell when others ask differently.
    const [file] = [...files.filter((path) => stem(path) === name), ...files];
    wanted.set(file, (wanted.get(file) ?? new Set()).add(name));
  }
  const ids = new Map<string, Map<string, string>>();
  for (const { filename, text } of sources.pbs) {
    const base = pbsBaseName(filename);
    if (!base || !BY_ID.some(([, kind]) => kind === base)) continue;
    const known = ids.get(base) ?? new Map<string, string>();
    for (const { header } of parsePbsText(text).sections) known.set(header.toLowerCase(), header);
    ids.set(base, known);
  }
  for (const { path } of assets) {
    const slash = path.lastIndexOf("/"), folder = path.slice(0, slash), name = stem(path.slice(slash + 1));
    const kind = BY_ID.find(([where]) => where.test(folder))?.[1], known = kind && ids.get(kind);
    if (!known) continue;
    // The ID can be followed by a form, a gender and so on.
    for (let end = name.length; end > 0; end = name.lastIndexOf("_", end - 1)) {
      const id = known.get(name.slice(0, end).toLowerCase());
      if (id) { wanted.set(path, (wanted.get(path) ?? new Set()).add(`${folder}/${id}${name.slice(end)}`)); break; }
    }
  }
  return [...wanted].flatMap(([path, names]) => {
    const now = stem(path);
    if (names.size === 1 && names.has(now)) return [];
    const [first] = names, folder = path.slice(0, path.lastIndexOf("/") + 1);
    return [{ path, wanted: [...names].sort(), fix: names.size === 1 && first.startsWith(folder) ? first.slice(folder.length) : undefined }];
  }).sort((a, b) => a.path.localeCompare(b.path));
}
