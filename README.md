<div align="center">

# Essentials Studio Mobile

**Make a Pokémon Essentials game on your phone.**

[![Release](https://img.shields.io/github/v/release/xbaconator9000x/Essentials-Studio-Mobile?include_prereleases&style=flat-square&label=release)](https://github.com/xbaconator9000x/Essentials-Studio-Mobile/releases)
[![Android](https://img.shields.io/badge/Android-8.0+-3DDC84?style=flat-square&logo=android&logoColor=white)](#download)
[![Essentials](https://img.shields.io/badge/Pokémon_Essentials-v21.1_and_v22-1E66F5?style=flat-square)](#which-versions-of-essentials)
[![Licence](https://img.shields.io/badge/licence-MIT-10B981?style=flat-square)](#licence-and-credits)

</div>

RPG Maker XP is a Windows program from 2004. Essentials Studio Mobile opens the same projects on an Android phone and edits them there: maps, events, scripts, Pokémon, trainers, items, text, art and sound. It reads and writes the original files, so you can go back to RPG Maker XP whenever you like.

It also runs on a computer and in a web browser.

| Home | Map | Sprite workshop | New Pokémon |
|---|---|---|---|
| ![Home screen on a phone](docs/phone_home.png) | ![A map on a phone](docs/phone_map.png) | ![Drawing a sprite on a phone](docs/phone_sprite_workshop.png) | ![Making a new Pokémon on a phone](docs/phone_new_pokemon.png) |

## Download

Get the APK from the [releases page](https://github.com/xbaconator9000x/Essentials-Studio-Mobile/releases). You need Android 8.0 or newer on a 64-bit ARM phone, which is nearly all of them.

1. Zip your project folder, the one with `Game.rxproj` in it, and put the ZIP on your phone.
2. Install the APK and open the app.
3. Import the ZIP, edit away, then export a new ZIP when you are done.

Your original ZIP is never changed.

> **This is a preview.** Keep a backup of your project. From v0.2.0 on, new versions install over the top and keep your projects. v0.1.0 has to be uninstalled first, and uninstalling deletes the projects inside the app, so export them before you do.

### Which versions of Essentials

v22 and v21.1 are the ones it is built for. v20.1 projects work in testing too. For v19 you can edit maps and events and play the game, but the game data editors will not open. Older than v19 is not supported.

## What's in it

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

### New Trainers
Somebody to battle, start to finish: their name, their kind (or a new kind of your own), how they look in battle and on the map, and their team. The team builder shows the moves each Pokémon would really know, every move it can learn, what the team is weak to, and what winning pays. Start it from Game data, or straight from the map while placing a trainer.

### Sprite Workshop
Draw any picture in the game, or start a new one: Pokémon fronts, backs and icons, trainers, items, walking sprites, followers, tilesets, autotiles and pictures. Pencil, eraser, fill, shapes, shading along the drawing's own colours, and select, with layers, mirrored drawing, and a picture to trace. Walking sprites and icons open one step at a time, with the step before showing faintly. Colour limits for Heart & Soul (GBA) and HeartGold (DS) count what you use, bring a drawing down to 15 colours and tidy strays. The shiny is drawn along with the normal one as a change of colours. Preview shows a Pokémon in battle, an icon in the party and a person walking. One finger draws, two move and zoom, holding still picks up a colour, and a pointer can keep your finger out of the way. Unfinished drawings and their layers are kept on the device.

### Plugins
See which Essentials plugins a project has, install more from a ZIP, update them, turn them off or remove them. Before installing, it shows which files are added and which of yours are different, and warns when a plugin is missing something it needs or clashes with another. A save point is made first.

### Town Map
Tap a square and say what is there: its name, what is worth seeing, where Fly lands, and a switch that keeps it hidden until later. Drag to give a whole route its name. With Essentials v22, region pictures can be any size and squares any shape, and each place can have a picture of its own.

### Battle Animations
For Essentials v22. Watch any move's animation in the app, from either side, a frame at a time if you like. Copy one for a move of your own, then change its colours, speed, pictures, sizes, timing and sounds. Anything finer can be changed as text, with the preview beside it. It is not a full timeline editor.

### Event Editor
Every RMXP command type, sorted into searchable categories. Multi-line commands (Show Text, Comment, Script) fold their continuation lines into a single editable block, just like RMXP itself presents them. A dedicated **Pokémon Essentials** category provides one-click inserts for wild battles, trainer battles, item/Pokémon gifts, badge checks, screen fades, fly destinations, and more, each pre-filled with the correct PE API call. Bigger commands get rich parameter editors (conditional branches, variable control, move routes, audio, transfers). Full copy/paste/duplicate, undo/redo.

### PBS Data Editor
A purpose-built editor for the PBS files of a v20.1, v21.1 or v22 project:

| Panel | What you can edit |
|---|---|
| **Pokémon** | Base stats · Types · Abilities · Level-up / TM / tutor / egg moves · Evolutions · EV yield · Category · Pokédex entry · Wild held items · Incense · Egg groups · Metrics · **Forms** (per-form types, stats, abilities, Mega Stone) |
| **Moves** | Power · Accuracy · PP · Category · Type · Function code (autocomplete across ~200 PE effect functions) · Flags · Priority · Effect chance · Description |
| **Items** | Price · Pocket · Field use · Battle use · BP price · Move (TM/HM/TR) · Consumable · Flags · Description, with icon thumbnails in the list |
| **Types** | Damage relations · Icon position · Pseudo-type · Flags |
| **Trainers** | Trainer types with sprite previews and BGM fields · Pictures · Team builder (moves, item, ability, nature, IVs, EVs, nickname, Poké Ball, shadow flag) |
| **World** | Per-map flags · Environment · Weather · Healing spot · Battle backgrounds · Fly destination · Parent map · **Map connections** (table editor + visual canvas diagram) · **Region map** (tap where each map is on the town map) |
| **Town map** | Regions, their pictures and squares · Place names · Points of interest · Fly destinations · Hidden places |
| **Animations** | Every battle animation in a v22 project |
| **Settings** | Starting map/position · Start money · Start item storage · Wild/trainer battle BGMs · Surf/Bicycle BGMs · Player character list with all charset fields |

### Script Editor
CodeMirror 6 with Ruby syntax highlighting, per-script dirty tracking, and **global search** across every script at once (Ctrl+Shift+F).

### Database Editor
All 13 standard RMXP database tabs (Actors, Classes, Skills, Items, Weapons, Armors, Enemies, Troops, States, Animations, Tilesets, Common Events, System). Common Events and Troop battle events use the same full event command editor as the map editor.

## On a computer

![The map editor on a computer](docs/desktop.png)

| PBS editor | Event editor |
|---|---|
| ![Pokémon panel](docs/pbs_editor_pokemon.png) | ![Event editor with the Pokémon Essentials commands](docs/event_editor_pe.png) |

There is no desktop download yet, so you build it yourself.

You need [Node.js](https://nodejs.org/) 22, stable [Rust](https://www.rust-lang.org/tools/install), and the [Tauri v2 system packages](https://v2.tauri.app/start/prerequisites/).

```bash
npm install
npm run tauri dev      # run it while you work on it
npm run tauri build    # makes an installer in src-tauri/target/release/bundle/
```

For an Android build, set up the Android SDK and NDK as well, then:

```bash
npm run tauri android init
npm run tauri android build -- --apk --debug --target aarch64
```

### Web app

The same editor in a browser: **[open it here](https://xbaconator9000x.github.io/Essentials-Studio-Mobile/)**. Import a project ZIP, edit it, export a ZIP. Projects stay in the browser and are never uploaded, and it keeps working offline. Clearing your browser data deletes them, so export often.

On an iPhone or iPad, open it in Safari, tap Share, then **Add to Home Screen**, and use it from there. Add it before you import a project, because Safari and the Home Screen app keep separate copies.

To run it yourself:

```bash
rustup target add wasm32-wasip1
npm run build:webapp    # builds the site into dist-web
npm run preview:webapp  # opens it at http://localhost:5173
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

## How it works

React and TypeScript for the screens, Rust for the files, [Tauri v2](https://v2.tauri.app/) to hold them together. The web app runs the same Rust code, compiled to WebAssembly.

```
src/                 screens and editors
  components/        one folder per editor
  services/          everything that is not a screen, with most of the tests
src-tauri/src/
  commands/          reading and writing maps, events, PBS, scripts, plugins, art, save points
  marshal/           reader and writer for Ruby's Marshal format
src-web/             the same commands, built for the browser
tests/               unit, screen and browser tests
```

### Data formats

**`.rxdata`**, Ruby's binary Marshal v4.8 format. The Rust backend includes a complete reader/writer for every RMXP object type (`RPG::Map`, `RPG::Event`, `RPG::Tileset`, `RPG::System`, `Table`, `Color`, `Tone`, `RPG::AudioFile`, …). `Scripts.rxdata` is zlib-compressed and handled transparently.

**PBS `.txt`**, Section-based plain text (`[SECTION_ID]` / `Key = Value`). The Rust parser handles inline comments on section headers, optional fields, multi-value lists, and the field names of v20.1 to v22. Edits round-trip cleanly without disturbing unrecognised fields.

## What's been tested, and what hasn't

Every change is tested automatically: importing a project, editing it, saving, exporting, and checking that files nobody touched come out exactly the same. The main screens are also run on an Android emulator. Ready-made events, recipes, game data edits, new Pokémon, new trainers, town maps and battle animations have been run in the real game engine, mostly on v20.1, v21.1 and v22.

Not tested yet: handing over to JoiPlay on a real phone, `Game.exe` on Windows, a real iPhone or iPad (Safari's engine passes the same tests as Chrome), Firefox, and big projects with a lot of plugins. If you try any of those, [let me know how it goes](https://github.com/xbaconator9000x/Essentials-Studio-Mobile/issues).

## What's next

- Desktop downloads

What changed in each version is on the [releases page](https://github.com/xbaconator9000x/Essentials-Studio-Mobile/releases).

## Licence and credits

I'm Wade ([xbaconator9000x](https://github.com/xbaconator9000x)). This is built on [Essentials Studio](https://github.com/doranteseduardo/rmxp-editor) by [doranteseduardo](https://github.com/doranteseduardo), who made the original desktop editor and lists it under the MIT licence. My changes are under MIT too.

Pokémon Essentials is by Maruno and its contributors. No game files or Pokémon art come with this app.

<sub>Not affiliated with Nintendo, The Pokémon Company, Enterbrain, Maruno, or the Pokémon Essentials team.</sub>
