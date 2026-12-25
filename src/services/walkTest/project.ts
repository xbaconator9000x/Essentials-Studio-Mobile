/** Reads what a walk test needs from the open project. Nothing here writes to it. */
import type { MapInfo, MapRenderData } from "../../types";
import { loadAllTilesetImages, loadCharacterImage } from "../imageLoader";
import { parseConnections } from "../mapConnections";
import { filesFor } from "../pbsFiles";
import { combineEncounters } from "../pbsEncounters";
import { WalkMusic } from "./music";
import { getMapProperties, invoke, listPbsFiles, loadDatabase, loadMap, loadMapEvents, loadPbsFile, loadSystemData, loadTileset, readRawPbsFile } from "../tauriApi";
import type { CommonEvent, WalkMap, WalkSetup } from "./world";

export interface MapImages { tileset: HTMLImageElement | null; autotiles: (HTMLImageElement | null)[] }

export interface WalkProject {
  setup: WalkSetup;
  /** Pictures for a map already loaded. */
  images: Map<number, MapImages>;
  character(name: string): HTMLImageElement | null;
  start: { mapId: number; x: number; y: number };
  music: WalkMusic;
  switchNames: string[];
  variableNames: string[];
}

const FALLBACK_SPRITES = ["trainer_POKEMONTRAINER_Red", "boy_walk", "trchar000"];

export async function openWalkProject(
  projectPath: string,
  mapInfos: Record<number, MapInfo>,
  /** The map being edited, with tiles that may not be saved yet. */
  edited: MapRenderData | null,
  onPicture: () => void,
  sounds: { on: boolean; onSilent: (message: string) => void },
): Promise<WalkProject> {
  const [system, common, files] = await Promise.all([
    loadSystemData(projectPath),
    loadDatabase(projectPath, "CommonEvents.rxdata").catch(() => []),
    listPbsFiles(projectPath).catch(() => [] as string[]),
  ]);
  const file = (name: string) => files.find((candidate) => candidate.toLowerCase() === `${name}.txt`);

  const connections = (await Promise.all((file("map_connections") ? filesFor("map_connections", files) : [])
    .map((name) => readRawPbsFile(projectPath, name).catch(() => "")))).flatMap(parseConnections);

  const encounterFiles = await Promise.all((file("encounters") ? filesFor("encounters", files) : []).map(async (filename) =>
    ({ filename, text: await readRawPbsFile(projectPath, filename).catch(() => "") })));
  const encounters = new Map(combineEncounters(encounterFiles).filter((entry) => !entry.mapVersion).map((entry) => [entry.mapId, entry.tables]));
  const music = new WalkMusic((assetType, assetName) => invoke("read_project_audio", { projectPath, assetType, assetName }), sounds.on, sounds.onSilent);

  // The first player character's walking and running pictures.
  let walk = "", run = "";
  if (file("metadata")) {
    const sections = await loadPbsFile(projectPath, file("metadata")!).catch(() => []);
    for (const section of sections) {
      const field = (name: string) => section.fields.find((entry) => entry.key === name)?.value?.trim() ?? "";
      walk ||= field("WalkCharset") || field("PlayerA").split(",")[1]?.trim() || "";
      run ||= field("RunCharset") || field("PlayerA").split(",")[4]?.trim() || "";
    }
  }
  const pictures = new Map<string, HTMLImageElement | null>();
  const fetchPicture = async (name: string) => {
    pictures.set(name, null);
    pictures.set(name, await loadCharacterImage(projectPath, name).catch(() => null));
    onPicture();
    return pictures.get(name) ?? null;
  };
  let playerSprite = "";
  for (const name of [walk, ...FALLBACK_SPRITES]) {
    if (name && await fetchPicture(name)) { playerSprite = name; break; }
  }
  const playerRunSprite = run && run !== walk && playerSprite === walk && await fetchPicture(run) ? run : undefined;

  const images = new Map<number, MapImages>();
  return {
    images,
    music,
    character(name) {
      if (!name) return null;
      if (!pictures.has(name)) void fetchPicture(name);
      return pictures.get(name) ?? null;
    },
    start: { mapId: system.start_map_id, x: system.start_x, y: system.start_y },
    switchNames: system.switches,
    variableNames: system.variables,
    setup: {
      connections, encounters, music,
      commonEvents: common as unknown as (CommonEvent | null)[],
      switchNames: system.switches,
      variableNames: system.variables,
      playerSprite, playerRunSprite,
      async loadMap(id): Promise<WalkMap | null> {
        if (!mapInfos[id]) return null;
        const [data, { events }, properties] = await Promise.all([
          edited?.id === id ? edited : loadMap(projectPath, id), loadMapEvents(projectPath, id),
          getMapProperties(projectPath, id).catch(() => null),
        ]);
        const tileset = await loadTileset(projectPath, data.tileset_id);
        images.set(id, await loadAllTilesetImages(projectPath, tileset.tileset_name, tileset.autotile_names));
        return {
          id, name: mapInfos[id].name, width: data.width, height: data.height, tiles: data.tiles, events,
          passages: tileset.passages, priorities: tileset.priorities, terrainTags: tileset.terrain_tags,
          bgm: properties?.autoplay_bgm ? { name: properties.bgm_name, volume: properties.bgm_volume, pitch: properties.bgm_pitch } : null,
          bgs: properties?.autoplay_bgs ? { name: properties.bgs_name, volume: properties.bgs_volume, pitch: properties.bgs_pitch } : null,
        };
      },
    },
  };
}
