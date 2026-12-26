<div align="center">

# Essentials Studio

**A modern, cross-platform editor for Pokémon Essentials v21.1 projects**

[![Tauri](https://img.shields.io/badge/Tauri-v2-FFC131?style=flat-square&logo=tauri)](https://v2.tauri.app/)
[![React](https://img.shields.io/badge/React-19-61DAFB?style=flat-square&logo=react)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178C6?style=flat-square&logo=typescript)](https://www.typescriptlang.org/)
[![Rust](https://img.shields.io/badge/Rust-stable-CE422B?style=flat-square&logo=rust)](https://www.rust-lang.org/)
[![License](https://img.shields.io/badge/License-MIT-10B981?style=flat-square)](LICENSE)

![Title screen](docs/title_screen.png)

The original RPG Maker XP editor is a 32-bit Windows app from 2004. Essentials Studio replaces it with a native, cross-platform desktop application that reads and writes both `.rxdata` binary files and the full Pokémon Essentials PBS text format — no Ruby runtime, no Wine, no compromises.

</div>

---

## Screenshots

| PBS Editor — Pokémon | PBS Editor — Items |
|---|---|
| ![Pokémon panel](docs/pbs_editor_pokemon.png) | ![Items panel](docs/pbs_editor_items.png) |

| Event Editor — PE Commands | |
|---|---|
| ![Event editor with Pokémon Essentials command picker](docs/event_editor_pe.png) | |

---

## What's inside

### Map Editor
Tile painting across 3 layers, full autotile support (all 48 patterns), pencil / rectangle / fill / eraser tools, undo/redo, zoom, pan, grid overlay. Events layer shows inline sprite previews. Right-click context menu for copying events and setting the starting position.

### Play the Game
Runs the real game from its title screen, or from any tile with the party, items, badges and switches you choose. It plays a test copy that follows your project a changed file at a time, so nothing in the game can touch your work, and test saves stay apart from real ones. When something goes wrong in the game, the error shows up in the editor with a button to the event it came from. On Windows it starts `Game.exe`, on Android it hands over to [JoiPlay](https://joiplay.cyou), and anywhere else you get the copy as a ZIP. For Essentials v19 and later.

### Walk Test
Walk around your maps as the player without leaving the app. Doors, map edges, ledges, water, messages, choices, switches and trainers all work, and it tells you about problems it runs into, like a door to a map that does not exist. It asks you how battles went, and skips scripts it does not know. Wild Pokémon appear by your encounter tables, and music plays. Battles and menus are not part of it, and it never changes your project.

### Ready-Made Events
Tap a tile and choose a person, trainer, door, item, shop, nurse, sign, gift Pokémon and more. Fill in a short form and the whole event is written for you, the way Essentials writes its own. Doors can make their way back on the other map too. They are ordinary events, so you can change anything afterwards.

### World View
Every connected map in its place on one screen. Drag a map until its edge meets another and the connection is written for you, with an undo. It points out connections that do not line up or lead to maps that are gone.

### Save Points
Copies of your maps, events, game data, scripts and plugins to go back to. One is made by itself when you open a project you have changed. You can see what would change before going back, and going back can be undone too.

### Stamps
Put down a tree, a house or any piece of a map in one tap, with every layer it uses. The app finds things that repeat on your maps by itself, and you can save your own from any map. Stamps belong to a tileset, so they work on every map drawn with it.

### Game Text
Every line the player reads, on one screen: messages, choices, words inside scripts, and the names and descriptions in the game data. Search it, change it, find and replace across it, or take it out as a spreadsheet to translate and bring it back. Codes such as `\PN` are checked, nothing is written until you save, and a save point is made first.

### Recipes and Snippets
In the event editor, Insert also offers ready-made pieces to fill in: someone who wants an item, a trade, a move tutor, a battle the story goes on from, a present given once. Save any part of an event to use again in another, or share it as text.

### Art and Sound
Every picture and sound in the game, by folder. Look, listen, add your own, replace or delete. Files that are not what their name says are turned away before the game can trip over them.

### New Pokémon
A Pokémon of your own from one picture: the plain background is taken away, it is sized for battle, and the back, shinies and icon are made from it until you choose your own. It starts with another Pokémon's stats and moves, and joins its evolutions and Pokédexes. Any Pokémon's pictures and cry can be changed later.

### Sprite Workshop
Draw any picture in the game, or start a new one: Pokémon fronts, backs and icons, trainers, items, walking sprites, followers, tilesets, autotiles and pictures. Pencil, eraser, fill, shapes, shading along the drawing's own colours, and select, with layers, mirrored drawing, and a picture to trace. Walking sprites and icons open one step at a time, with the step before showing faintly. Colour limits for Heart & Soul (GBA) and HeartGold (DS) count what you use, bring a drawing down to 15 colours and tidy strays. The shiny is drawn along with the normal one as a change of colours. Preview shows a Pokémon in battle, an icon in the party and a person walking. One finger draws, two move and zoom, holding still picks up a colour, and a pointer can keep your finger out of the way. Unfinished drawings and their layers are kept on the device.

### Plugins
See which Essentials plugins a project has, install more from a ZIP, update them, turn them off or remove them. Before installing, it shows which files are added and which of yours are different, and warns when a plugin is missing something it needs or clashes with another. A save point is made first.

### Event Editor
Every RMXP command type, organised into searchable categories. Multi-line commands (Show Text, Comment, Script) fold their continuation lines into a single editable block — just like RMXP itself presents them. A dedicated **Pokémon Essentials** category provides one-click inserts for wild battles, trainer battles, item/Pokémon gifts, badge checks, screen fades, fly destinations, and more — each pre-filled with the correct PE API call. Complex commands get rich parameter editors (conditional branches, variable control, move routes, audio, transfers). Full copy/paste/duplicate, undo/redo.

### PBS Data Editor
A purpose-built editor for every PBS file in a PE v21.1 project:

| Panel | What you can edit |
|---|---|
| **Pokémon** | Base stats · Types · Abilities · Level-up / TM / tutor / egg moves · Evolutions · EV yield · Category · Pokédex entry · Wild held items · Incense · Egg groups · Metrics · **Forms** (per-form types, stats, abilities, Mega Stone) |
| **Moves** | Power · Accuracy · PP · Category · Type · Function code (autocomplete across ~200 PE effect functions) · Flags · Priority · Effect chance · Description |
| **Items** | Price · Pocket · Field use · Battle use · BP price · Move (TM/HM/TR) · Consumable · Flags · Description — with icon thumbnails in the list |
| **Types** | Damage relations · Icon position · Pseudo-type · Flags |
| **Trainers** | Trainer types with sprite previews and BGM fields · Full party builder per trainer (moves, item, ability, nature, IVs, EVs, nickname, Poké Ball, shadow flag) |
| **World** | Per-map flags · Environment · Weather · Healing spot · Battle backgrounds · Fly destination · Parent map · **Map connections** (table editor + visual canvas diagram) · **Region map** (drag pins directly onto the map image) |
| **Settings** | Starting map/position · Start money · Start item storage · Wild/trainer battle BGMs · Surf/Bicycle BGMs · Player character list with all charset fields |

### Script Editor
CodeMirror 6 with Ruby syntax highlighting, per-script dirty tracking, and **global search** across every script at once (Ctrl+Shift+F).

### Database Editor
All 13 standard RMXP database tabs (Actors, Classes, Skills, Items, Weapons, Armors, Enemies, Troops, States, Animations, Tilesets, Common Events, System). Common Events and Troop battle events use the same full event command editor as the map editor.

---

## Stack

| Layer | Technology |
|---|---|
| Frontend | React 19 · TypeScript · Vite |
| Desktop shell | Tauri v2 (Rust) |
| Binary parser | Custom Ruby Marshal v4.8 reader/writer (pure Rust) |
| PBS parser | Custom section-based text reader/writer (pure Rust) |
| Map rendering | HTML5 Canvas 2D · `requestAnimationFrame` |
| Code editor | CodeMirror 6 |
| Audio preview | rodio (Rust) |
| Theme | Catppuccin Latte |

---

## Getting started

**Prerequisites:** [Node.js](https://nodejs.org/) v18+, [Rust](https://www.rust-lang.org/tools/install) stable, [Tauri v2 system deps](https://v2.tauri.app/start/prerequisites/)

```bash
npm install          # install frontend dependencies
npm run tauri dev    # development (hot reload)
npm run tauri build  # production bundle → src-tauri/target/release/bundle/
```

---

### Web app

The same editor also runs in a browser, with nothing to install. Import a project ZIP, edit it, then export a ZIP. Projects stay in the browser's own storage and are never uploaded, and it keeps working offline.

```sh
rustup target add wasm32-wasip1
npm run build:webapp    # builds the site into dist-web
npm run preview:webapp  # tries it at http://localhost:5173
```

`dist-web` can go on any static host. For a site in a subfolder, set `WEB_BASE=/folder/` when building.

## Keyboard shortcuts

| Shortcut | Context | Action |
|---|---|---|
| `Ctrl+O` | Global | Open project folder |
| `Ctrl+S` | Global | Save all dirty editors |
| `Ctrl+Z` / `Ctrl+Y` | Map · Event Editor | Undo / Redo |
| `Ctrl+Shift+F` | Script Editor | Global search across all scripts |
| `Double-click` | Map canvas | Open / create event |
| `Right-click` | Map canvas | Context menu (copy/paste event, set start) |
| `Middle-click drag` | Map canvas | Pan |
| `Ctrl+scroll` | Map canvas | Zoom |
| `Insert` / `Delete` | Event command list | Add / remove command |
| `Ctrl+C` / `V` / `D` | Event command list | Copy / Paste / Duplicate |

---

## Architecture

```
src/
├── App.tsx                        # Root — project state, unified save context
├── components/
│   ├── MapEditor/                 # Canvas tile editor
│   ├── EventEditor/               # Page editor, command picker, move route editor
│   │   └── CommandParamEditor     # Rich editors for complex command parameters
│   ├── ScriptEditor/              # CodeMirror panel + global search
│   ├── DatabaseEditor/            # 13 RMXP data tabs + shared controls
│   └── PbsEntityEditor/           # PBS file editor shell
│       ├── panels/                # One panel per PBS file
│       └── shared/                # ChipListEditor, EntityListPanel, TypeChip…
└── services/
    ├── pbsUnified.ts              # PBS loaders (all entity types)
    ├── pbsDistributor.ts          # PBS serializers
    ├── pbsIndex.ts                # Cross-file section index (autocomplete)
    ├── eventCommands.ts           # Command catalog + PE command library
    └── mapRenderer.ts             # Tile/autotile/event canvas renderer

src-tauri/src/
├── commands/                      # Tauri IPC handlers
│   ├── pbs.rs                     # PBS read / write / section parse
│   ├── map.rs                     # Map load / save
│   ├── database.rs                # All rxdata database files
│   ├── scripts.rs                 # Scripts.rxdata (zlib + Marshal)
│   └── audio.rs                   # Audio preview
└── marshal/                       # Ruby Marshal v4.8 reader + writer
```

### Data formats

**`.rxdata`** — Ruby's binary Marshal v4.8 format. The Rust backend includes a complete reader/writer for every RMXP object type (`RPG::Map`, `RPG::Event`, `RPG::Tileset`, `RPG::System`, `Table`, `Color`, `Tone`, `RPG::AudioFile`, …). `Scripts.rxdata` is zlib-compressed and handled transparently.

**PBS `.txt`** — Section-based plain text (`[SECTION_ID]` / `Key = Value`). The Rust parser handles inline comments on section headers, optional fields, multi-value lists, and all PE v21.1 field names. Edits round-trip cleanly without disturbing unrecognised fields.

---

## Roadmap

```
[x] Ruby Marshal v4.8 parser / serializer
[x] Map editor — layers, autotiles, drawing tools, undo/redo, zoom/pan
[x] Event editor — full command set, move routes, character sprites
[x] Multi-line command folding (Show Text / Comment / Script)
[x] Pokémon Essentials command library
[x] Database editor — all 13 RMXP tabs
[x] Script editor — CodeMirror 6, Ruby highlighting, global search
[x] PBS editor — Pokémon, Moves, Items, Types, Trainers
[x] PBS editor — Map Metadata, Global Metadata (Settings)
[x] Region map pin editor (drag on real map image)
[x] Map connections — table + visual canvas diagram
[x] Pokémon Forms (per-form types, stats, abilities, Mega Stone)
[x] Encounter editor — visual encounter table per map zone
[x] Walk test — walk the maps as the player, with events, doors and trainers
[x] Ready-made events, world view and save points
[x] Stamps, and plugins from a ZIP
[x] Play the real game from any tile, with its errors brought back to the editor
[x] Game text screen with find and replace, and spreadsheet translation
[x] Recipes, and a snippet library
[x] Your own art and sound, and new Pokémon from one picture
```

---

<div align="center">
  <sub>Not affiliated with Enterbrain, Maruno, or the Pokémon Essentials team · MIT License</sub>
</div>
