<div align="center">

# Essentials Studio Mobile

**Make a Pokémon Essentials game on your phone.**

[![Release](https://img.shields.io/github/v/release/xbaconator9000x/Essentials-Studio-Mobile?include_prereleases&style=flat-square&label=release)](https://github.com/xbaconator9000x/Essentials-Studio-Mobile/releases)
[![Downloads](https://img.shields.io/github/downloads/xbaconator9000x/Essentials-Studio-Mobile/total?style=flat-square&label=downloads)](https://github.com/xbaconator9000x/Essentials-Studio-Mobile/tree/stats)
[![Android](https://img.shields.io/badge/Android-8.0+-3DDC84?style=flat-square&logo=android&logoColor=white)](#android)
[![Web app](https://img.shields.io/badge/web_app-open_it-F59E0B?style=flat-square)](https://xbaconator9000x.github.io/Essentials-Studio-Mobile/)
[![Essentials](https://img.shields.io/badge/Pokémon_Essentials-v21.1_and_v22-1E66F5?style=flat-square)](#which-versions-of-essentials-work)
[![Licence](https://img.shields.io/badge/licence-MIT-10B981?style=flat-square)](#licence-and-credits)

</div>

Essentials Studio Mobile is my phone version of [Essentials Studio](https://github.com/doranteseduardo/rmxp-editor), a desktop editor for Pokémon Essentials games by doranteseduardo.

RPG Maker XP only runs on Windows, so if you're away from your PC you can't really work on your game. This opens the same project on Android or in a web browser, and you can edit pretty much all of it there: maps, events, scripts, Pokémon, trainers, items, text, art and sound. It saves to the same files that RPG Maker XP uses, so you can go back and forth between the two.

| Home | Map | Sprite workshop | New Pokémon |
|---|---|---|---|
| ![Home screen on a phone](docs/phone_home.png) | ![A map on a phone](docs/phone_map.png) | ![Drawing a sprite on a phone](docs/phone_sprite_workshop.png) | ![Making a new Pokémon on a phone](docs/phone_new_pokemon.png) |

## The guide

There are 41 step by step guides with screenshots, from importing your game to making your own Mega Evolutions. You can read them three ways:

- **In the app**, under Help. It works offline.
- **[Here on GitHub](docs/MANUAL.md)**, with a page for each chapter. Tap the one you want.
- **[As a PDF](docs/Essentials-Studio-Mobile-Guide.pdf)**, if you'd rather have it open next to you or print it.

If you've never used it before, start with [importing a game and making your first change](docs/manual/first-changes.md). If you know Essentials already, [these are the chapters on abilities, moves, types and the rest](docs/MANUAL.md#pokémon-and-battles).

## Get it

This is still a preview, so please keep a backup of your project.

### Android

The APK is on the [releases page](https://github.com/xbaconator9000x/Essentials-Studio-Mobile/releases). You need Android 8.0 or newer and a 64-bit ARM phone, which is nearly all of them.

From v0.4.0 the app will tell you when there's a new version. Updates install over the top and keep your projects. If you're still on v0.1.0, export your projects before you update, because that one has to be uninstalled first and your projects go with it.

### Web app

[Open it here](https://xbaconator9000x.github.io/Essentials-Studio-Mobile/). It's the same editor with nothing to install, and it works offline once it has loaded. Your projects stay in your browser and don't get uploaded anywhere. That also means clearing your browser data will delete them, so export often.

### iPhone and iPad

Open the web app in Safari, tap Share, then Add to Home Screen, and use it from there. Do this before you import a project, because Safari and the Home Screen version keep separate copies. It hasn't been tried on a real iPhone yet, so if you give it a go, let me know whether it works.

### Getting started

1. Zip your project folder (the one with `Data` and `Graphics` in it).
2. Import the ZIP and make your changes.
3. Export a new ZIP when you're done.

Your original ZIP never gets changed. If the game is a few folders deep, or there are other files next to it, the app finds the game and tells you how many files it left out. The app takes ZIPs up to 4 GB and the web app up to 1 GB. A finished game works too, as long as its data isn't locked inside an encrypted `Game.rgssad` file.

### Which versions of Essentials work

It's built for v22 and v21.1. v20.1 projects have worked in testing too. For v19 you can edit maps and events and play the game, but the game data editors won't open. Anything older than that isn't supported.

## What it can do

### Maps

The map editor has all three layers, autotiles, and the usual pencil, rectangle, fill and eraser. If you use the same trees or houses a lot, you can save them as stamps and put the whole thing down in one tap. It'll also pick out pieces that repeat on your maps by itself.

World view puts all of your connected maps on one screen. Drag a map until its edge meets another and it writes the connection for you, rather than you having to work out the offsets. The town map can be edited as well, including where Fly takes you.

### Events

You can make a normal event with any RPG Maker XP command, but for the common ones you don't have to. Tap a tile, choose what you want (a trainer, item, door, shop, nurse, starter, gym leader, scene and so on), fill in a short form, and it writes the event. It's an ordinary event after that, so you can still open it up and change it.

There are also recipes for smaller things to drop into an event, like a trade, a move tutor, or counting what the player has found, and you can save parts of your own events to use again.

### Pokémon, trainers and game data

To make a new Pokémon you only need one picture. It removes the background if it's a plain colour, sizes it for battle, and makes the back, shinies and icon from it. Those are just there to get you going, so swap in your own when you have them.

Trainers can be made from start to finish, including their sprites and team. The team builder shows which moves each Pokémon would know at that level and what the team is weak to.

Moves, abilities, items, types, encounters and the rest of the PBS files have their own editors, so you don't have to do it all in a text file. New moves can borrow the effect of one that's already there. New abilities and items can do the same, or you can choose what they do, like powering up a type or restoring HP. None of that needs any code.

If your project is on v22, you can also watch its battle animations and copy one for your own move, then change the colours, speed, size, timing and sounds. It's not a full timeline editor though.

### Art, sound and text

The sprite workshop can draw or edit any picture in the game. It has layers, shading, and a picture to trace, and you can see how a sprite looks in battle or walking around before you save it. If you want your sprites to match GBA or DS style, there are colour limits for both. You can also make a new character out of two you already have, by putting one's head on the other's body.

You can also go through all of the pictures and sounds in the game, and add, replace or delete them, and choose which font the game uses. Game text puts every line the player reads on one screen, which helps with fixing typos. It can go out as a spreadsheet and come back in if you're translating.

### Testing your game

Play the game runs the actual game, either from the title screen or from a tile you choose, with whatever party, items and badges you want. It uses a copy, so nothing you do in there can affect your project. On Android it needs [JoiPlay](https://joiplay.cyou), on Windows it uses `Game.exe`, and in the web app you get the copy as a ZIP.

Walk test is quicker. It lets you walk around your maps inside the editor, with doors, ledges, messages and switches all working. It doesn't do battles or menus.

The to-do list is for keeping track of what your game still needs. You can link a task to a map and tap it to go straight there. It's saved as a text file in your project, so it comes along when you export and you can open it on your PC.

Check goes through your project looking for problems, like a door that leads to a map that doesn't exist, or someone the player can't walk to. Save points let you go back if you break something.

### Everything else

There's a script editor with search across all of your scripts, all 13 of the RPG Maker XP database tabs, and a plugin manager that shows you which files a plugin will change before you install it.

## On a computer

![The map editor on a computer](docs/desktop.png)

| Game data | Event editor |
|---|---|
| ![Pokémon panel](docs/pbs_editor_pokemon.png) | ![Event editor with the Pokémon Essentials commands](docs/event_editor_pe.png) |

There's no desktop download yet, so use the [web app](https://xbaconator9000x.github.io/Essentials-Studio-Mobile/) for now, or build it yourself (instructions are further down).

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

## What's been tested and what hasn't

Every change goes through automatic tests. They import a project, edit it, save, export it, and check that everything else in the project comes out exactly the same as it went in. The main screens get run on an Android emulator too, and the things it makes (events, Pokémon, trainers, town maps, battle animations) have been loaded in the real game engine.

What hasn't been tested yet:

- Playing through JoiPlay on a real phone
- `Game.exe` on Windows
- A real iPhone or iPad (it passes the same tests in Safari's engine, but that's not the same thing)
- Firefox
- Big projects with a lot of plugins

If you try any of these, or something breaks, please [open an issue](https://github.com/xbaconator9000x/Essentials-Studio-Mobile/issues/new/choose) and tell me what happened. You can also do it from Settings in the app, which fills in your version and phone for you.

What's done and what's coming up is on the [progress page](PROGRESS.md). The [releases page](https://github.com/xbaconator9000x/Essentials-Studio-Mobile/releases) has the changes for each version.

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

The screens are React and TypeScript, and Rust does the file handling, with [Tauri v2](https://v2.tauri.app/) connecting the two. The web app uses the same Rust code compiled to WebAssembly.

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

I'm Wade ([xbaconator9000x](https://github.com/xbaconator9000x)). This is built on [Essentials Studio](https://github.com/doranteseduardo/rmxp-editor) by [doranteseduardo](https://github.com/doranteseduardo), who made the original desktop editor and lists it under the MIT licence. My changes are under MIT too.

Pokémon Essentials is by Maruno and its contributors. No game files or Pokémon art come with this app.

<sub>Not affiliated with Nintendo, The Pokémon Company, Enterbrain, Maruno, or the Pokémon Essentials team.</sub>
