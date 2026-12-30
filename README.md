<div align="center">

# Essentials Studio Mobile

**Make a Pokémon Essentials game on your phone.**

[![Release](https://img.shields.io/github/v/release/xbaconator9000x/Essentials-Studio-Mobile?include_prereleases&style=flat-square&label=release)](https://github.com/xbaconator9000x/Essentials-Studio-Mobile/releases)
[![Android](https://img.shields.io/badge/Android-8.0+-3DDC84?style=flat-square&logo=android&logoColor=white)](#android)
[![Web app](https://img.shields.io/badge/web_app-open_it-F59E0B?style=flat-square)](https://xbaconator9000x.github.io/Essentials-Studio-Mobile/)
[![Essentials](https://img.shields.io/badge/Pokémon_Essentials-v21.1_and_v22-1E66F5?style=flat-square)](#which-versions-of-essentials-work)
[![Licence](https://img.shields.io/badge/licence-MIT-10B981?style=flat-square)](#licence-and-credits)

</div>

G'day, I'm Wade. This is my editor for Pokémon Essentials games. It started as doranteseduardo's desktop editor, and I've been turning it into something you can use on a phone.

RPG Maker XP only runs on Windows. This opens the same projects on Android, or in your browser, and lets you edit pretty much everything: maps, events, scripts, Pokémon, trainers, items, text, art and sound. It saves to the same files RPG Maker XP uses, so you can swap between the two whenever you want.

It's free and open source.

| Home | Map | Sprite workshop | New Pokémon |
|---|---|---|---|
| ![Home screen on a phone](docs/phone_home.png) | ![A map on a phone](docs/phone_map.png) | ![Drawing a sprite on a phone](docs/phone_sprite_workshop.png) | ![Making a new Pokémon on a phone](docs/phone_new_pokemon.png) |

## Get it

> **It's still a preview, so keep a backup of your project.**

### Android

Grab the APK from the [releases page](https://github.com/xbaconator9000x/Essentials-Studio-Mobile/releases). You need Android 8.0 or newer on a 64-bit ARM phone, which is nearly all of them.

The app tells you when there's a new version. It installs over the top and keeps your projects. The only exception is v0.1.0: export your projects first, because you have to uninstall that one and it takes them with it.

### Web app

**[Open it here](https://xbaconator9000x.github.io/Essentials-Studio-Mobile/).** It's the same editor, nothing to install, and it works offline once it's loaded. Your projects stay in your browser and never get uploaded. Clearing your browser data deletes them though, so export often.

### iPhone and iPad

Open the web app in Safari, tap Share, then **Add to Home Screen**, and use it from there. Do that before you import anything, because Safari and the Home Screen app keep separate copies. I haven't tried it on a real iPhone yet, so let me know how you go.

### Getting started

1. Zip your project folder, the one with `Game.rxproj` in it.
2. Import the ZIP and edit away.
3. Export a new ZIP when you're done.

Your original ZIP is never changed.

### Which versions of Essentials work

I build it for v22 and v21.1. v20.1 projects work in testing too. With v19 you can edit maps and events and play the game, but the game data editors won't open. Anything older isn't supported.

## What you can do with it

### Maps

- **Map editor.** Paint across all three layers with a pencil, rectangle, fill or eraser. Autotiles join up by themselves, and there's undo, zoom and a grid.
- **World view.** See every connected map in its place on one screen. Drag a map until it meets another and the connection is made for you. It also points out connections that are broken.
- **Stamps.** Put down a tree, a house or any piece of a map in one tap. The app finds pieces that repeat on your maps, and you can save your own.
- **Town map.** Tap a square and say what's there, where Fly lands, and what's worth seeing. Drag to name a whole route. With v22, region pictures can be any size.

### Events and story

- **Ready-made events.** Tap a tile, pick a person, trainer, door, item, shop, nurse, sign or gift Pokémon, and fill in a short form. You get an ordinary event that you can change however you like.
- **Event editor.** Every RPG Maker XP command, in categories you can search, plus a Pokémon Essentials category for things like wild battles, gifts and badge checks.
- **Recipes and snippets.** Ready-made pieces to drop into an event, like a trade, a move tutor or someone who wants an item. You can save parts of your own events to use again or share.
- **Game text.** Every line the player reads, on one screen. Search it, change it, find and replace, or export it as a spreadsheet to translate and bring back in.

### Pokémon, trainers and game data

- **New Pokémon.** Start from one picture. The app cuts out a plain background, sizes it for battle, and makes the back, shinies and icon until you add your own.
- **New trainers.** Their name, look and team, start to finish. The team builder shows which moves each Pokémon would know and what the team is weak to.
- **Game data.** Pokémon and forms, moves, items, types, trainers, encounters and map settings, without editing PBS files by hand.
- **Battle animations (v22).** Watch any move's animation. Copy one for your own move, then change its colours, speed, pictures, sizes, timing and sounds. It isn't a full timeline editor.

### Art and sound

- **Sprite workshop.** Draw or edit any picture in the game, with layers, shading, mirrored drawing and a picture to trace. You can preview it in battle, in the party or walking around. There are colour limits for GBA and DS style sprites if you want them.
- **Art and sound.** Look through every picture and sound in the game, and add, replace or delete them.

### Testing and staying safe

- **Play the game.** Start the real game from the title screen or any tile, with the party, items and badges you choose. It plays a copy, so it can't mess up your project. If the game throws an error, the editor shows it to you. Android uses [JoiPlay](https://joiplay.cyou), Windows uses `Game.exe`, and anywhere else you get the copy as a ZIP.
- **Walk test.** Walk around your maps without leaving the app. Doors, ledges, messages, switches and wild encounters work. Battles and menus don't, and it never changes your project.
- **Save points.** Copies of your maps, events, game data, scripts and plugins that you can go back to.
- **Check.** Looks through your project for problems, like doors to maps that don't exist.
- **Plugins.** Install, update, turn off or remove Essentials plugins. It shows you which files a plugin changes before you say yes.

### Scripts and the database

- **Scripts.** Ruby highlighting, and search across every script at once.
- **Database.** All 13 RPG Maker XP tabs, including common events and tilesets.

## On a computer

![The map editor on a computer](docs/desktop.png)

| Game data | Event editor |
|---|---|
| ![Pokémon panel](docs/pbs_editor_pokemon.png) | ![Event editor with the Pokémon Essentials commands](docs/event_editor_pe.png) |

There's no desktop download yet. The easiest way is to use the [web app](https://xbaconator9000x.github.io/Essentials-Studio-Mobile/), or you can build it yourself (see below).

<details>
<summary>Keyboard shortcuts</summary>

| Shortcut | Where | What it does |
|---|---|---|
| `Ctrl+O` | Anywhere | Open a project folder |
| `Ctrl+S` | Anywhere | Save everything |
| `Ctrl+Z` / `Ctrl+Y` | Map, event editor | Undo / redo |
| `Ctrl+Shift+F` | Scripts | Search every script |
| Double-click | Map | Open or create an event |
| Right-click | Map | Copy or paste an event, set the start |
| Middle-click drag | Map | Move around |
| `Ctrl+scroll` | Map | Zoom |
| `Insert` / `Delete` | Event commands | Add / remove a command |
| `Ctrl+C` / `V` / `D` | Event commands | Copy / paste / duplicate |

</details>

## What's been tested, and what hasn't

Every change gets tested automatically: import a project, edit it, save, export, then check that anything nobody touched comes out exactly the same. The main screens also run on an Android emulator. Events, recipes, game data, new Pokémon, new trainers, town maps and battle animations have been run in the real game engine as well.

These haven't been tested yet:

- Playing through JoiPlay on a real phone
- `Game.exe` on Windows
- A real iPhone or iPad (Safari's engine passes the same tests as Chrome)
- Firefox
- Big projects with a lot of plugins

If you try any of those, or something breaks, [let me know](https://github.com/xbaconator9000x/Essentials-Studio-Mobile/issues).

Next up is a proper desktop download. What changed in each version is on the [releases page](https://github.com/xbaconator9000x/Essentials-Studio-Mobile/releases).

## Building it yourself

You need [Node.js](https://nodejs.org/) 22, stable [Rust](https://www.rust-lang.org/tools/install), and the [Tauri v2 system packages](https://v2.tauri.app/start/prerequisites/).

```bash
npm install
npm run tauri dev      # run it while you work on it
npm run tauri build    # makes an installer in src-tauri/target/release/bundle/
```

For Android, set up the Android SDK and NDK as well, then:

```bash
npm run tauri android init
npm run tauri android build -- --apk --debug --target aarch64
```

For the web app:

```bash
rustup target add wasm32-wasip1
npm run build:webapp    # builds the site into dist-web
npm run preview:webapp  # opens it at http://localhost:5173
```

`dist-web` can go on any static host. For a site in a subfolder, set `WEB_BASE=/folder/` when building.

### How it works

The screens are React and TypeScript, the file handling is Rust, and [Tauri v2](https://v2.tauri.app/) holds them together. The web app runs the same Rust code, compiled to WebAssembly.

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

It reads and writes two kinds of file:

- **`.rxdata`** is Ruby's Marshal 4.8 format. RPG Maker XP keeps maps, events, tilesets and scripts in it.
- **PBS `.txt`** is plain text with `[SECTION_ID]` headings and `Key = Value` lines, for v20.1 to v22. Fields the editor doesn't know are left as they are.

## Licence and credits

This is built on [Essentials Studio](https://github.com/doranteseduardo/rmxp-editor) by [doranteseduardo](https://github.com/doranteseduardo), who made the original desktop editor and lists it under the MIT licence. My changes are under MIT too.

Pokémon Essentials is by Maruno and its contributors. No game files or Pokémon art come with this app.

<sub>Not affiliated with Nintendo, The Pokémon Company, Enterbrain, Maruno, or the Pokémon Essentials team.</sub>
