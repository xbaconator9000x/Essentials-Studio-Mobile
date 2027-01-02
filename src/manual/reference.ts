import type { Page } from "./pages";

/** What each part does and why you'd use it. Words between ** are what the app calls it, and a test checks that it still does. */
export const REFERENCE: readonly Page[] = [
  { id: "basics", title: "How it works", text: `
Essentials Studio Mobile opens the same project that RPG Maker XP does, and it saves to the same files. You can do some work on your phone, take it back to your PC, and keep going from there.

Nothing gets uploaded. The app works on its own copy of your project, and that copy stays on your device until you delete it.

## The four buttons at the bottom

- **Projects** is home. Everything you can edit opens from here, and your maps are listed underneath.
- **Maps** is the map you have open.
- **Sprites** is the sprite workshop.
- **Settings** has the theme, updates, and a way to report problems.

The Back button or gesture closes whatever is on top. If you have changes that would be lost, it asks first.

## Save and Export ZIP

**Save** writes your changes into the app's copy. **Export ZIP** makes a ZIP of that copy for you to take somewhere else. If your PC doesn't have your changes, it's because they haven't been exported.

If you're on a computer, or a tablet on its side, you get a wider layout with the same editors along the top. This manual describes the phone one.` },

  { id: "projects", title: "Importing, exporting and backups", text: `
## What you can import

Use a ZIP of your project folder, with \`Data\` and \`Graphics\` in it. It doesn't matter if the game is a few folders deep or has other files next to it. The app finds the game and tells you how many files it left out. If there's more than one game in the ZIP, it lists them so you can split them up.

The app takes ZIPs up to 4 GB. The web app takes up to 1 GB.

Essentials v22 and v21.1 are what it's made for. v20.1 has worked too. With v19 you can edit maps and events, but not the game data. Anything older isn't supported.

Finished games work as long as the data isn't locked inside an encrypted \`Game.rgssad\` file. If it is, you'll need the project from whoever made it.

## More than one project

Each ZIP you import is its own project. Open **Switch project or import ZIP** on **Projects** to change between them or bring in another.

Importing the same game twice makes two separate copies. It doesn't update the first one, so export your changes before you start on a new ZIP.

## Getting it back to your PC

Tap **Export ZIP**, move it to your computer, unpack it, and open \`Game.rxproj\`. Playtest it once from RPG Maker XP. Essentials reads the PBS files when you do that, which is when changes to your Pokémon, trainers and items make it into the game.

## Keep a backup

Uninstalling the app deletes the projects inside it. So does clearing your browser's data if you use the web app. This is still a preview, so please keep your original ZIP somewhere safe and export often.` },

  { id: "maps", title: "The map editor", text: `
Maps open view only, because it's far too easy to paint on one while you're scrolling. Tap **Edit map** to change things, and **Done** when you're finished. If that annoys you, turn on **Open projects ready to edit** in **Settings**.

## Layers

There are three layers of tiles and one for events. Layer 1 is the ground. Layers 2 and 3 go over the top, so that's where your trees, furniture and roofs go.

Whether something goes over the player's head isn't up to the layer. It's the tile's priority, and that belongs to the tileset.

## Tools

- **Pen** paints the tile you picked, and **Erase** takes tiles off the layer you're on.
- **Fill** covers everything joined up that's the same tile.
- **Pick** copies a tile from the map, so you don't have to find it in the tileset.
- **Rect** fills in a box.
- **Select** picks out an area to copy, move, flip or keep as a stamp.
- **Stamps** has pieces you've saved, and pieces the app found repeated on your maps.
- **Pan** lets you move the map with one finger.

The last four are under **More**. Two fingers will always move and zoom the map, whatever tool you're on.

## What you can see

The eye at the top opens **View options**. **Collision** is the handy one. It marks the edges that block the player, so you can see where you've left a gap in the trees.

## Making and changing maps

Use **New map** above the map list. Press and hold a map in the list to rename it, delete it or open its **Properties...**, which has the size, tileset and music.` },

  { id: "events", title: "Events", text: `
An event is anything on the map that does something: people, doors, items, signs, or a cutscene that plays by itself.

Choose the **Events** layer and tap an event to open it. To make one, tap **New event** and then a tile. You'll get a list of the common ones, and each has a short form. There's also **Blank event** if you'd rather build it yourself.

## Pages

An event can have a few pages, and only one runs at a time. The game starts at the last page and works backwards until it finds one whose conditions are met.

That's why an item ball has two. The first gives you the item and turns on a self switch. The second needs that self switch and is empty, so the ball's gone when you come back.

If an event is doing the wrong thing, check the page order and the conditions before you touch anything else.

## Commands and recipes

Tap the insert button in an event to add a command. There are three tabs:

- **Commands** has everything in RPG Maker XP. The ones Essentials doesn't use are marked, so you don't waste time on them.
- **Recipes** are short forms for things like a yes or no question, a trade, a move tutor, counting things, or checking for badges.
- **Yours** has pieces you've kept from your own events. Select some commands and choose **Save for later**, then drop them into any other event.

## Switches

A switch is on or off for the whole game. A self switch belongs to one event, which is what you want for most things. Use a normal switch when something in one place has to change something somewhere else, like a guard who moves after you beat the gym.

To see where a switch gets used, open **Find** on **Projects** and choose **Switch**.` },

  { id: "world", title: "World view and the town map", text: `
## World view

**World** shows your connected maps laid out the way the player walks them. You can drag maps together, take them apart, or start a walk test from one. When you move a map, its connections to everything around it are worked out again.

Indoor maps won't be there. They're joined by doors, and doors are events.

## Town map

This is the one the player opens in the game. Go to **Game data** and choose **Town map**.

Tap a square to give it a name, say what's there, and choose where Fly lands. Drag to carry on a route, and use **Eraser** to take squares away. **Region settings** is where you change the picture and the size of the squares.

For the game to know where the player is, each map needs a spot on the town map too. That's in **Game data** under **World**, on the **Region Map** tab.` },

  { id: "game-data", title: "Game data", text: `
**Game data** is the PBS files with proper editors on top, so you don't have to remember which line goes where. Choose what you're editing at the top, then tap **Records** for the list.

- **Pokémon**: stats, moves, evolutions, forms, pictures and where they sit in battle.
- **Trainers**: trainer types, and each trainer's team.
- **Encounters**: what's wild on each map.
- **Moves**, **Abilities**, **Items** and **Types**. To choose which Pokémon learn a move from a TM or a tutor, open the move and tap **Who can learn it…**
- **World**: what each map is like, such as its weather, whether you can ride a bike, and where Teleport goes.
- **Town map** and **Animations**.
- **Settings**: starting money, music and the player characters.
- **Other files** has anything left over, as text.

## IDs

Everything has an internal ID, like \`PIKACHU\`. Your events and scripts use the ID and not the name, so you can change a name whenever you like.

If you want to change the ID itself, use **Rename…** next to it. That changes it everywhere it's used. Typing over it in a text file won't.

## Move effects

The effect is what makes a move do something, and it points to code. Choosing one from the list works straight away. If you want an effect nobody has written, somebody has to write it, and that goes in **Scripts** or a plugin.` },

  { id: "animations", title: "Battle animations", text: `
This needs an Essentials v22 project. Before that, battle animations were stored in a completely different way, and this can't open them.

Go to **Game data** and choose **Animations**. You can play each one, go through it a frame at a time, and see it from the foe's side.

The easiest way to make one is to start from something close:

1. Find a move that looks a bit like yours.
2. Tap **Copy for another move** and choose your move.
3. Change the colours, speed, sizes, timing and sounds.

Recolouring gets you a long way. It isn't a full timeline editor though, so for something completely new you'll still want the one that comes with Essentials on your PC. **Edit as text** is there if you know the format.

The preview doesn't show everything. Masks and tiled backdrops are missing, so check those in the game.` },

  { id: "sprites", title: "The sprite workshop", text: `
Any picture in the game can be opened and drawn on here, including tilesets and icons. The [drawing guide](#draw) goes through it step by step. This is the rest of it.

## Layers

Your layers are kept on your device. The game only ever gets one flat picture, so you can come back later and move things without having to redraw them.

## Colours

Tap the big square to open **Colours**. You can change one colour everywhere in the drawing, keep palettes to use again, and set the limit for a GBA or DS game. If you're over the limit, it finds the closest colours for you.

## Shinies

If the shiny is the same drawing in different colours, you only draw it once. Choose what each colour turns into and both get saved. Some shinies are drawn separately, and the app will tell you when that's the case.

## Walking sprites

These have four steps in each of four directions. The arrows next to the brush size go through them one at a time, and tapping between them shows all sixteen. Under **Edit** you can copy the step before, or make the right side from the left, which saves drawing it twice.

To make a new person out of two you already have, see [Make a new NPC without drawing one](#make-character).

## If you close it halfway

Your drawing is kept. Look under **Carry on** the next time you open the workshop.` },

  { id: "files", title: "Art, sound and game text", text: `
## Art and sound

Every picture and sound in the project, in folders. You can look at them, play them, replace them, or add your own.

File names matter. An event asks for a picture by its name, so if you delete one or replace it with a different name, the event won't find it. If you use **Replace**, the name stays the same.

From v22, capitals matter as well when the game is played on a phone. **Check** finds those and can fix them for you.

## Game text

Every line the player reads, from events, scripts and game data. It's good for finding typos, and for changing a name you've used in fifty places.

Lines can have codes in them, like the one that puts in the player's name. If you lose one while you're changing a line, it tells you which.` },

  { id: "testing", title: "Testing your game", text: `
## Walk test

This is built in, and it starts straight away. You walk around your real maps with working doors, ledges, messages, switches, music and wild Pokémon.

It doesn't do battles or menus, and it skips most scripts. When it gets to something it can't do, it makes a note and keeps going. Those notes also tell you about real problems, like a door that leads nowhere.

Its options let you walk through walls, put yourself somewhere else, and turn switches on. Nothing you do in there is saved.

## Play the game

This runs the actual game in JoiPlay on Android, or with \`Game.exe\` on Windows. [There's a guide for it](#play).

## Check

**Check** reads the whole project and lists what it finds. Tap anything in the list to go to it. It looks for:

- Doors to maps or places that don't exist
- Pokémon, moves, items and trainers that are mentioned but aren't in the game data
- Missing character pictures
- People and items the player can't walk to
- Places where the player arrives and can't move

The last two are worked out from your tiles. It counts surfing and ledges, and it ignores trees and boulders that can be cleared. If it says you can't reach someone you put up on a cliff on purpose, that's fine. It's a warning, not an error.

It can't tell you whether your game is fun, or whether the third gym is too hard. You still have to play it.

## Find

Searches everything at once: dialogue, scripts and game data. You can also look up everywhere a switch, variable, common event or map gets used.` },

  { id: "todo", title: "The to-do list", text: `
This is for keeping track of what your game still needs. Add a task, mark it as being worked on, and tick it off when it's done. Link one to a map and you can go straight there from the list.

It's saved as a text file in your project. That means it comes with you when you export, and you can read it on your PC.` },

  { id: "plugins", title: "Scripts and plugins", text: `
## Scripts

The same scripts you'd see in RPG Maker XP, with a search that goes through all of them. If you don't know Ruby, leave these alone. Most of what you'd want to change is somewhere else in the app.

## Plugins

Download the plugin as a ZIP, open **Plugins** and choose **Install a ZIP**. Before it does anything, it shows you which files it'll add or change and whether it needs another plugin first. It also makes a save point.

- Check that the plugin is for your version of Essentials. One made for v20 usually won't work on v21.1.
- Install them one at a time and run the game after each one. If you add five and it breaks, you won't know which one did it.
- **Turn off** keeps a plugin in your project without loading it, so you can find out if it's the one causing trouble.

A plugin is code, and it can do whatever the game can do. Only install ones from people you trust. Most of them want to be credited too.

## Database

These are RPG Maker XP's own tabs. Essentials only uses a few of them, and the list is split up so you can see which. **Tilesets** is the one you'll want most, because that's where you set what blocks the player, what goes over their head, and which tiles count as grass or water.` },

  { id: "trouble", title: "When something goes wrong", text: `
## My ZIP won't import

Read what the message says first, because it's usually specific. The common ones are a ZIP that didn't finish downloading, a game with its data locked in \`Game.rgssad\`, or a version of Essentials that's too old.

## My changes aren't in the game

- Did you **Save** and then **Export ZIP**? You need both.
- Did you unpack the new ZIP, or open your old folder?
- If it's game data, have you playtested it from RPG Maker XP since? That's when the PBS files get read.

## The player can't walk somewhere

Open the map, tap the eye, and turn on **Collision**. If a tile is blocking and it shouldn't be, change it in **Database** under **Tilesets**. That changes it on every map that uses the tileset.

## An event won't start

Check what sets it off. Most people use the action button. Cutscenes usually run by themselves, and the last command should turn on a switch so it doesn't run again forever. Then check the page order.

## The player is stuck after a cutscene

Something is still running. It's nearly always an event that starts by itself and never turns itself off.

## The screen went black

Something faded out and nothing faded back in. Look for a fade or a screen tint with no matching one after it.

## The game won't start after I installed a plugin

Go to **Plugins** and turn it off. If that doesn't fix it, go back to the save point that was made before you installed it.

## It's the app that's broken

Tap **Report a problem** in **Settings**. It fills in your version and phone for you. Tell me what you were doing when it happened, and add a screenshot if you can. You need a free GitHub account, and anyone can read what you post there.` },

  { id: "words", title: "What the words mean", text: `
- **Autotile**: a tile that joins up with itself, like water or paths. It picks its own edges.
- **Common event**: a list of commands you can run from any event.
- **Encounter**: running into a wild Pokémon.
- **Event**: anything on a map that does something.
- **Form**: another version of the same Pokémon, like a regional one.
- **Passage**: whether you can walk on a tile, and from which sides.
- **PBS**: the text files Essentials keeps its game data in.
- **Priority**: whether a tile is drawn over the player.
- **Script**: code, written in Ruby.
- **Self switch**: on or off, for one event only. There are four of them: A, B, C and D.
- **Switch**: on or off, for the whole game.
- **Terrain tag**: a number on a tile that tells the game what it is, such as grass, water or a ledge.
- **Tileset**: the picture a map's tiles come from.
- **Variable**: a number the game remembers.` },

  { id: "more", title: "Where to learn more", text: `
This manual is about doing things in this app. Essentials itself goes a lot deeper, and other people have already explained it well.

- The [Essentials wiki](https://essentialsengine.miraheze.org) is the real documentation. Go there when you want to know every setting in a PBS file, or how a script works.
- Thundaga has a long series of video tutorials on YouTube. They're done on a PC, but the ideas are the same, and it's a good way to see a whole game come together.
- [Eevee Expo](https://eeveeexpo.com) has plugins, tilesets, sprites and people who'll answer questions.
- [PokéCommunity](https://www.pokecommunity.com) has older guides and a forum for fan games.

If something you read there says to open a window in RPG Maker XP, it's probably in this app under a similar name. The [list of words](#words) helps with that.` },
];
