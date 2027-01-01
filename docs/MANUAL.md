# Essentials Studio Mobile manual

This is the same manual that's in the app under Help, where it works offline. It's written for the phone layout.

**Guides**

- [Import a game and make your first change](#first-changes)
- [Paint a map, and save a house as a stamp](#paint-map)
- [Add a person who gives an item](#person)
- [Make a door that goes both ways](#door)
- [Make a new trainer and put them on a route](#trainer)
- [Add your own Pokémon](#new-pokemon)
- [Choose which wild Pokémon live on a map](#wild)
- [Draw or fix a sprite on your phone](#draw)
- [Make a new NPC without drawing one](#make-character)
- [Join two routes together](#connect)
- [Play your game on your phone](#play)
- [Fix typos, or translate your game](#fix-text)
- [Go back after you've broken something](#undo-mess)

**Manual**

- [How it works](#basics)
- [Importing, exporting and backups](#projects)
- [The map editor](#maps)
- [Events](#events)
- [World view and the town map](#world)
- [Game data](#game-data)
- [Battle animations](#animations)
- [The sprite workshop](#sprites)
- [Art, sound and game text](#files)
- [Testing your game](#testing)
- [The to-do list](#todo)
- [Scripts and plugins](#plugins)
- [When something goes wrong](#trouble)
- [What the words mean](#words)

# Guides

<a id="first-changes"></a>

## Import a game and make your first change

Start here if you've just installed it. You'll bring your game in, change one thing and get it back out, so you know the whole loop works before you put any real time into it.

1. On your computer, find your project folder. It's the one with `Data` and `Graphics` in it. Zip the whole folder and get the ZIP onto your phone.
2. In the app, tap **Import Essentials Project ZIP** and choose it. Big games take a minute.
3. Tap **Maps** at the bottom, then the map's name at the top to choose a different map.
4. Maps open view only so you don't paint on something by accident. Tap **Edit map**.
5. Tap **Tiles**, tap the tile you want, then close the tiles and tap the map to paint it.
6. Tap **Save**.
7. Tap **Export ZIP** and choose where it goes. This is the one you take back to your computer.

Your original ZIP never gets touched, so if you don't like what you did, you can import it again and start over.

If you only remember one thing, it's that Save keeps your work in the app and Export ZIP gets it out. You need both.

<a id="paint-map"></a>

## Paint a map, and save a house as a stamp

Painting one tile at a time is fine for paths. For trees and houses it gets old pretty quickly, so that's what stamps are for.

1. Open the map and tap **Edit map**.
2. Choose a layer along the top. Ground goes on 1, and things that sit on the ground go on 2 or 3.
3. Tap **Tiles** and pick a tile. Drag across a few if you want to paint them together.
4. Paint with one finger. Use two fingers to move the map or zoom in.
5. To cover a big area, use **Fill**, or **Rect** for a box. **Rect** is under **More**.

Now for the stamp:

1. Tap **More**, then **Select**, and drag a box around a house that's already on your map.
2. Tap **Stamp**, give it a name, then **Save stamp**.
3. Tap the map wherever you want another one. The bottom of the stamp goes on the tile you tap.

A stamp takes every layer with it, so the roof still goes over the player. They're also under **Stamps** later on, along with pieces the app found repeated on your maps.

**Undo** goes back as many steps as you need, so don't be too careful.

<a id="person"></a>

## Add a person who gives an item

You can build this out of event commands if you want to, but there's no need. The form writes the same event for you.

1. Open the map, tap **Edit map**, then choose the **Events** layer.
2. Tap **New event**, then tap the tile they should stand on.
3. Choose **Person**.
4. Choose their picture and which way they face, then write what they say. Each line is its own message box.
5. Under **Gives**, choose the item and how many.
6. Fill in **Says afterwards**. That's what they say every time after they've handed it over.
7. Tap **Make it**, or **Make and try it** to go straight into a walk test and talk to them.

What you get is a normal event. Tap it on the **Events** layer and you'll see the commands, and you can change any of them.

<a id="door"></a>

## Make a door that goes both ways

A door is really two events, one on each map. Forgetting the second one is how you end up stuck inside a house, so the app can make both.

1. Open the map with the building on it, tap **Edit map** and choose the **Events** layer.
2. Tap **New event**, then tap the door.
3. Choose **Door**.
4. Next to **Leads to**, tap **Choose a place**. Pick the inside map and tap the tile the player should arrive on.
5. Leave **Make the way back too** on. It works out where the exit should go, and you can move it if it guessed wrong.
6. Tap **Make and try it** and walk in and out.

For stairs, caves and doormats, use **Stairs or exit** instead. It's the same form without the door opening.

<a id="trainer"></a>

## Make a new trainer and put them on a route

There are two halves to this. The trainer and their team live in the game data, and the event on the map just points to them.

First, the trainer:

1. On **Projects**, tap **Game data**, then choose **Trainers** from the list at the top.
2. Tap **Records**, then **+ New trainer**.
3. Give them a name. Use **Existing kind** for something like a Camper that's already in your game, or **New kind** to make your own and choose its pictures.
4. Tap **Add Pokémon** and build the team. You'll see what each one knows at that level, and what the whole team is weak to.
5. Write what they say when they lose, then tap **Add to the game**.

Then put them on the map:

1. Open the map, tap **Edit map** and choose the **Events** layer.
2. Tap **New event**, tap the tile, and choose **Trainer**.
3. Choose the trainer you just made.
4. Choose how far away they can spot the player, and what they say before and after.
5. Tap **Make and try it**. The walk test doesn't do battles, but it'll show you whether they notice you.

<a id="new-pokemon"></a>

## Add your own Pokémon

All you need to start is one picture of the front. The rest gets made from it, so the Pokémon works in the game straight away and you can replace things as you draw them.

1. On **Projects**, tap **Game data**. It opens on Pokémon.
2. Tap **Records**, then **+ New Pokémon**.
3. Give it a name and choose its front picture. If the background is a plain colour, it gets taken away.
4. Choose its type. **Start from** copies the stats, moves and abilities of a Pokémon that's already there, which beats filling in every box yourself.
5. If it evolves from something, turn that on and choose how.
6. Tap **Add to the game**.

The back, shinies and icon it makes are only there to get you going. The back is the front flipped around, so draw a real one when you can. They're on the **Pictures** tab, and **Draw** opens them in the sprite workshop.

Now it needs somewhere to live, so have a look at the wild Pokémon guide.

<a id="wild"></a>

## Choose which wild Pokémon live on a map

1. On **Projects**, tap **Game data** and choose **Encounters** from the list at the top.
2. Tap **Records** and choose the map. If it isn't there, use **+ Add Map**.
3. Use **+ Add encounter type…** for each way of finding them, like Land for grass, Water for surfing, or Old Rod.
4. Tap **+ Add Pokémon**, choose it, then set how common it is and its lowest and highest level.

The first number is its share, not a percentage. If you have one at 20 and one at 10, the first turns up twice as often. The app works out the actual percentage and shows it next to the number, so you don't have to make them add up to 100.

Encounters also need the right ground. If nothing shows up in your grass, the tile probably doesn't have a grass terrain tag. You can set that in **Database**, under **Tilesets**.

To check it, start a walk test, open its options and make sure **Wild Pokémon** is on. It'll tell you what you would have run into.

<a id="draw"></a>

## Draw or fix a sprite on your phone

1. Tap **Sprites** at the bottom.
2. Choose a folder and then the picture, or tap **New** to start from nothing.
3. One finger draws. Two fingers move and zoom the picture.
4. If you keep marking it while you're trying to move around, tap the hand next to **Fit**. One finger moves the picture until you tap it again.
5. Tap **Pick** and then the drawing to use a colour that's already there. Tap the big square for any other colour.
6. Tap the small picture in the corner to see it in a battle or walking around.
7. Tap **Save**.

A few things worth knowing:

- **Shade** makes what's under your finger darker or lighter using the colours you already have, so it's good for shadows.
- **Layers** lets you draw over the top without wrecking what's underneath.
- **Guides** can mirror your drawing, or put a picture behind it to trace.
- If you want it to look like a GBA or DS game, set a limit under **Colours**.

Everything is drawn at half the size of the file, because Essentials shows its pixel art doubled. That's why a 192 by 192 sprite is 96 by 96 in here.

<a id="make-character"></a>

## Make a new NPC without drawing one

If you need a town full of people and you can't draw, this is the quickest way I've got. It takes the head from one character and the body from another, and puts them together for all four directions.

1. Tap **Sprites**, then **Make a character from two others**.
2. Tap **Shuffle** until something looks good, or tap **Head from** and **Body from** to choose.
3. Tap any of the colours to change it. The head and body are separate, so you can change the hair and leave the shirt alone.
4. If the head's sitting wrong, tap **Adjust the fit**.
5. Give it a name and tap **Open it to save**.
6. Fix anything that looks off, then tap **Save**. It's now with your other characters and you can choose it for any event.

It uses the sprites that are already in your game. That means the credits for those sprites still apply, so keep them in your credits list.

It works best with sprites in the same style. Long hair and big hats can leave a stray pixel or two, which is why it opens in the editor before it's saved.

<a id="connect"></a>

## Join two routes together

If you've ever worked out connection offsets by hand, you'll know why this is here. You put the maps next to each other and it works out the numbers.

1. On **Projects**, tap **World**.
2. Tap **Add a map** if one of them isn't there yet.
3. Tap a map, then **Move**, and drag it until its edge touches the other one.
4. Use the arrows to move it one tile at a time until the paths line up.
5. Tap **Put here**. That saves it.
6. Tap a map and then **Walk here** to make sure you can cross.

If the player stops at the edge, it's nearly always a tile on the other side that can't be walked on.

<a id="play"></a>

## Play your game on your phone

**Walk test** and **Play the game** are two different things. Walk test is quick and it's built in, but there are no battles or menus. Play the game runs the actual game.

On Android you need [JoiPlay](https://joiplay.cyou) and its RPG Maker plugin. It's a separate app, it's free, and I didn't make it.

1. Install JoiPlay and its RPG Maker plugin, and let it see your files.
2. In your project, tap **Play the game**.
3. Start from **Title screen**, or tap **A place I choose** and pick any tile.
4. If you choose a place, you can also set the party, the bag, your badges, and which switches are on. That's how you test the eighth gym without playing through the first seven.
5. Tap **Play in JoiPlay**. The first time, you have to add the game in JoiPlay yourself. Tap + there and choose `Game.exe` from the folder the app tells you.
6. Wait for it to load. The first time is slow because the game has to read all of its data.

It always runs a copy, so nothing you do in there changes your project.

In the web app, you get the copy as a ZIP. Unpack it on your computer and run it there. JoiPlay hasn't been tested on many phones yet, so if it doesn't work on yours, please report it from **Settings**.

<a id="fix-text"></a>

## Fix typos, or translate your game

**Game text** puts everything the player reads in one place, so you don't have to open events one at a time to find a spelling mistake.

To fix something:

1. On **Projects**, tap **Game text** and search for it.
2. Tap the line, change it, and tap **Save**.
3. To change a word everywhere, tap **Replace**. It shows you what it'll change first.

To translate it:

1. Tap **Translate**, choose what you want to take out, then **Save a file**.
2. Open it in a spreadsheet and put the translation in its own column. Leave the others alone, because that's how it knows where each line goes.
3. Save it as CSV, then bring it back in from the same screen.
4. Tap **Look them over**, then save.

Make a save point first if you're translating the whole game.

<a id="undo-mess"></a>

## Go back after you've broken something

It happens. Save points are for when **Undo** isn't enough.

1. Before you try something big, tap **Save points** on **Projects**.
2. Give it a name you'll recognise and tap **Make one**.
3. If it goes wrong, open **Save points** again and tap the one you want. It lists what would change.
4. Tap **Go back to this**.

The app also makes one by itself when you open a project that has changed since last time.

Save points don't include pictures or sounds, because those would take up a heap of room. They're also kept inside the app, so they don't replace a proper backup. Export a ZIP now and then and put it somewhere else.

# Manual

<a id="basics"></a>

## How it works

Essentials Studio Mobile opens the same project that RPG Maker XP does, and it saves to the same files. You can do some work on your phone, take it back to your PC, and keep going from there.

Nothing gets uploaded. The app works on its own copy of your project, and that copy stays on your device until you delete it.

### The four buttons at the bottom

- **Projects** is home. Everything you can edit opens from here, and your maps are listed underneath.
- **Maps** is the map you have open.
- **Sprites** is the sprite workshop.
- **Settings** has the theme, updates, and a way to report problems.

The Back button or gesture closes whatever is on top. If you have changes that would be lost, it asks first.

### Save and Export ZIP

**Save** writes your changes into the app's copy. **Export ZIP** makes a ZIP of that copy for you to take somewhere else. If your PC doesn't have your changes, it's because they haven't been exported.

If you're on a computer, or a tablet on its side, you get a wider layout with the same editors along the top. This manual describes the phone one.

<a id="projects"></a>

## Importing, exporting and backups

### What you can import

Use a ZIP of your project folder, with `Data` and `Graphics` in it. It doesn't matter if the game is a few folders deep or has other files next to it. The app finds the game and tells you how many files it left out. If there's more than one game in the ZIP, it lists them so you can split them up.

The app takes ZIPs up to 4 GB. The web app takes up to 1 GB.

Essentials v22 and v21.1 are what it's made for. v20.1 has worked too. With v19 you can edit maps and events, but not the game data. Anything older isn't supported.

Finished games work as long as the data isn't locked inside an encrypted `Game.rgssad` file. If it is, you'll need the project from whoever made it.

### More than one project

Each ZIP you import is its own project. Open **Switch project or import ZIP** on **Projects** to change between them or bring in another.

Importing the same game twice makes two separate copies. It doesn't update the first one, so export your changes before you start on a new ZIP.

### Getting it back to your PC

Tap **Export ZIP**, move it to your computer, unpack it, and open `Game.rxproj`. Playtest it once from RPG Maker XP. Essentials reads the PBS files when you do that, which is when changes to your Pokémon, trainers and items make it into the game.

### Keep a backup

Uninstalling the app deletes the projects inside it. So does clearing your browser's data if you use the web app. This is still a preview, so please keep your original ZIP somewhere safe and export often.

<a id="maps"></a>

## The map editor

Maps open view only, because it's far too easy to paint on one while you're scrolling. Tap **Edit map** to change things, and **Done** when you're finished. If that annoys you, turn on **Open projects ready to edit** in **Settings**.

### Layers

There are three layers of tiles and one for events. Layer 1 is the ground. Layers 2 and 3 go over the top, so that's where your trees, furniture and roofs go.

Whether something goes over the player's head isn't up to the layer. It's the tile's priority, and that belongs to the tileset.

### Tools

- **Pen** paints the tile you picked, and **Erase** takes tiles off the layer you're on.
- **Fill** covers everything joined up that's the same tile.
- **Pick** copies a tile from the map, so you don't have to find it in the tileset.
- **Rect** fills in a box.
- **Select** picks out an area to copy, move, flip or keep as a stamp.
- **Stamps** has pieces you've saved, and pieces the app found repeated on your maps.
- **Pan** lets you move the map with one finger.

The last four are under **More**. Two fingers will always move and zoom the map, whatever tool you're on.

### What you can see

The eye at the top opens **View options**. **Collision** is the handy one. It marks the edges that block the player, so you can see where you've left a gap in the trees.

### Making and changing maps

Use **New map** above the map list. Press and hold a map in the list to rename it, delete it or open its **Properties...**, which has the size, tileset and music.

<a id="events"></a>

## Events

An event is anything on the map that does something: people, doors, items, signs, or a cutscene that plays by itself.

Choose the **Events** layer and tap an event to open it. To make one, tap an empty tile. You'll get a list of the common ones, and each has a short form. There's also **Blank event** if you'd rather build it yourself.

### Pages

An event can have a few pages, and only one runs at a time. The game starts at the last page and works backwards until it finds one whose conditions are met.

That's why an item ball has two. The first gives you the item and turns on a self switch. The second needs that self switch and is empty, so the ball's gone when you come back.

If an event is doing the wrong thing, check the page order and the conditions before you touch anything else.

### Commands and recipes

Tap the insert button in an event to add a command. There are three tabs:

- **Commands** has everything in RPG Maker XP. The ones Essentials doesn't use are marked, so you don't waste time on them.
- **Recipes** are short forms for things like a yes or no question, a trade, a move tutor, or checking for badges.
- **Yours** has pieces you've kept from your own events. Select some commands and choose **Save for later**, then drop them into any other event.

### Switches

A switch is on or off for the whole game. A self switch belongs to one event, which is what you want for most things. Use a normal switch when something in one place has to change something somewhere else, like a guard who moves after you beat the gym.

To see where a switch gets used, open **Find** on **Projects** and choose **Switch**.

<a id="world"></a>

## World view and the town map

### World view

**World** shows your connected maps laid out the way the player walks them. You can drag maps together, take them apart, or start a walk test from one. When you move a map, its connections to everything around it are worked out again.

Indoor maps won't be there. They're joined by doors, and doors are events.

### Town map

This is the one the player opens in the game. Go to **Game data** and choose **Town map**.

Tap a square to give it a name, say what's there, and choose where Fly lands. Drag to carry on a route, and use **Eraser** to take squares away. **Region settings** is where you change the picture and the size of the squares.

For the game to know where the player is, each map needs a spot on the town map too. That's in **Game data** under **World**, on the **Region Map** tab.

<a id="game-data"></a>

## Game data

**Game data** is the PBS files with proper editors on top, so you don't have to remember which line goes where. Choose what you're editing at the top, then tap **Records** for the list.

- **Pokémon**: stats, moves, evolutions, forms, pictures and where they sit in battle.
- **Trainers**: trainer types, and each trainer's team.
- **Encounters**: what's wild on each map.
- **Moves**, **Abilities**, **Items** and **Types**.
- **World**: what each map is like, such as its weather, whether you can ride a bike, and where you go when you black out.
- **Town map** and **Animations**.
- **Settings**: starting money, music and the player characters.
- **Other files** has anything left over, as text.

### IDs

Everything has an internal ID, like `PIKACHU`. Your events and scripts use the ID and not the name, so you can change a name whenever you like.

If you want to change the ID itself, use **Rename…** next to it. That changes it everywhere it's used. Typing over it in a text file won't.

### Move effects

The effect is what makes a move do something, and it points to code. Choosing one from the list works straight away. If you want an effect nobody has written, somebody has to write it, and that goes in **Scripts** or a plugin.

<a id="animations"></a>

## Battle animations

This needs an Essentials v22 project. Before that, battle animations were stored in a completely different way, and this can't open them.

Go to **Game data** and choose **Animations**. You can play each one, go through it a frame at a time, and see it from the foe's side.

The easiest way to make one is to start from something close:

1. Find a move that looks a bit like yours.
2. Tap **Copy for another move** and choose your move.
3. Change the colours, speed, sizes, timing and sounds.

Recolouring gets you a long way. It isn't a full timeline editor though, so for something completely new you'll still want the one that comes with Essentials on your PC. **Edit as text** is there if you know the format.

The preview doesn't show everything. Masks and tiled backdrops are missing, so check those in the game.

<a id="sprites"></a>

## The sprite workshop

Any picture in the game can be opened and drawn on here, including tilesets and icons. The [drawing guide](#draw) goes through it step by step. This is the rest of it.

### Layers

Your layers are kept on your device. The game only ever gets one flat picture, so you can come back later and move things without having to redraw them.

### Colours

Tap the big square to open **Colours**. You can change one colour everywhere in the drawing, keep palettes to use again, and set the limit for a GBA or DS game. If you're over the limit, it finds the closest colours for you.

### Shinies

If the shiny is the same drawing in different colours, you only draw it once. Choose what each colour turns into and both get saved. Some shinies are drawn separately, and the app will tell you when that's the case.

### Walking sprites

These have four steps in each of four directions. The arrows next to the brush size go through them one at a time, and tapping between them shows all sixteen. Under **Edit** you can copy the step before, or make the right side from the left, which saves drawing it twice.

To make a new person out of two you already have, see [Make a new NPC without drawing one](#make-character).

### If you close it halfway

Your drawing is kept. Look under **Carry on** the next time you open the workshop.

<a id="files"></a>

## Art, sound and game text

### Art and sound

Every picture and sound in the project, in folders. You can look at them, play them, replace them, or add your own.

File names matter. An event asks for a picture by its name, so if you delete one or replace it with a different name, the event won't find it. If you use **Replace**, the name stays the same.

From v22, capitals matter as well when the game is played on a phone. **Check** finds those and can fix them for you.

### Game text

Every line the player reads, from events, scripts and game data. It's good for finding typos, and for changing a name you've used in fifty places.

Lines can have codes in them, like the one that puts in the player's name. If you lose one while you're changing a line, it tells you which.

<a id="testing"></a>

## Testing your game

### Walk test

This is built in, and it starts straight away. You walk around your real maps with working doors, ledges, messages, switches, music and wild Pokémon.

It doesn't do battles or menus, and it skips most scripts. When it gets to something it can't do, it makes a note and keeps going. Those notes also tell you about real problems, like a door that leads nowhere.

Its options let you walk through walls, put yourself somewhere else, and turn switches on. Nothing you do in there is saved.

### Play the game

This runs the actual game in JoiPlay on Android, or with `Game.exe` on Windows. [There's a guide for it](#play).

### Check

**Check** reads the whole project and lists what it finds. Tap anything in the list to go to it. It looks for:

- Doors to maps or places that don't exist
- Pokémon, moves, items and trainers that are mentioned but aren't in the game data
- Missing character pictures
- People and items the player can't walk to
- Places where the player arrives and can't move

The last two are worked out from your tiles. It counts surfing and ledges, and it ignores trees and boulders that can be cleared. If it says you can't reach someone you put up on a cliff on purpose, that's fine. It's a warning, not an error.

It can't tell you whether your game is fun, or whether the third gym is too hard. You still have to play it.

### Find

Searches everything at once: dialogue, scripts and game data. You can also look up everywhere a switch, variable, common event or map gets used.

<a id="todo"></a>

## The to-do list

This is for keeping track of what your game still needs. Add a task, mark it as being worked on, and tick it off when it's done. Link one to a map and you can go straight there from the list.

It's saved as a text file in your project. That means it comes with you when you export, and you can read it on your PC.

<a id="plugins"></a>

## Scripts and plugins

### Scripts

The same scripts you'd see in RPG Maker XP, with a search that goes through all of them. If you don't know Ruby, leave these alone. Most of what you'd want to change is somewhere else in the app.

### Plugins

Download the plugin as a ZIP, open **Plugins** and choose **Install a ZIP**. Before it does anything, it shows you which files it'll add or change and whether it needs another plugin first. It also makes a save point.

- Check that the plugin is for your version of Essentials. One made for v20 usually won't work on v21.1.
- Install them one at a time and run the game after each one. If you add five and it breaks, you won't know which one did it.
- **Turn off** keeps a plugin in your project without loading it, so you can find out if it's the one causing trouble.

A plugin is code, and it can do whatever the game can do. Only install ones from people you trust. Most of them want to be credited too.

### Database

These are RPG Maker XP's own tabs. Essentials only uses a few of them, and the list is split up so you can see which. **Tilesets** is the one you'll want most, because that's where you set what blocks the player, what goes over their head, and which tiles count as grass or water.

<a id="trouble"></a>

## When something goes wrong

### My ZIP won't import

Read what the message says first, because it's usually specific. The common ones are a ZIP that didn't finish downloading, a game with its data locked in `Game.rgssad`, or a version of Essentials that's too old.

### My changes aren't in the game

- Did you **Save** and then **Export ZIP**? You need both.
- Did you unpack the new ZIP, or open your old folder?
- If it's game data, have you playtested it from RPG Maker XP since? That's when the PBS files get read.

### The player can't walk somewhere

Open the map, tap the eye, and turn on **Collision**. If a tile is blocking and it shouldn't be, change it in **Database** under **Tilesets**. That changes it on every map that uses the tileset.

### An event won't start

Check what sets it off. Most people use the action button. Cutscenes usually run by themselves, and the last command should turn on a switch so it doesn't run again forever. Then check the page order.

### The player is stuck after a cutscene

Something is still running. It's nearly always an event that starts by itself and never turns itself off.

### The screen went black

Something faded out and nothing faded back in. Look for a fade or a screen tint with no matching one after it.

### The game won't start after I installed a plugin

Go to **Plugins** and turn it off. If that doesn't fix it, go back to the save point that was made before you installed it.

### It's the app that's broken

Tap **Report a problem** in **Settings**. It fills in your version and phone for you. Tell me what you were doing when it happened, and add a screenshot if you can. You need a free GitHub account, and anyone can read what you post there.

<a id="words"></a>

## What the words mean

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
- **Variable**: a number the game remembers.
