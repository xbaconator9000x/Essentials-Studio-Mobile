import type { Page } from "./pages";

/** One job each, from start to finish. Words between ** are what the app calls it, and a test checks that it still does. */
export const GUIDES: readonly Page[] = [
  { id: "first-changes", title: "Import a game and make your first change", minutes: 5, text: `
Start here if you've just installed it. You'll bring your game in, change one thing and get it back out, so you know the whole loop works before you put any real time into it.

1. On your computer, find your project folder. It's the one with \`Data\` and \`Graphics\` in it. Zip the whole folder and get the ZIP onto your phone.
2. In the app, tap **Import Essentials Project ZIP** and choose it. Big games take a minute.
3. Tap **Maps** at the bottom, then the map's name at the top to choose a different map.
4. Maps open view only so you don't paint on something by accident. Tap **Edit map**.
5. Tap **Tiles**, tap the tile you want, then close the tiles and tap the map to paint it.
6. Tap **Save**.
7. Tap **Export ZIP** and choose where it goes. This is the one you take back to your computer.

Your original ZIP never gets touched, so if you don't like what you did, you can import it again and start over.

If you only remember one thing, it's that Save keeps your work in the app and Export ZIP gets it out. You need both.` },

  { id: "paint-map", title: "Paint a map, and save a house as a stamp", minutes: 6, text: `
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

**Undo** goes back as many steps as you need, so don't be too careful.` },

  { id: "person", title: "Add a person who gives an item", minutes: 4, text: `
You can build this out of event commands if you want to, but there's no need. The form writes the same event for you.

1. Open the map, tap **Edit map**, then choose the **Events** layer.
2. Tap **New event**, then tap the tile they should stand on.
3. Choose **Person**.
4. Choose their picture and which way they face, then write what they say. Each line is its own message box.
5. Under **Gives**, choose the item and how many.
6. Fill in **Says afterwards**. That's what they say every time after they've handed it over.
7. Tap **Make it**, or **Make and try it** to go straight into a walk test and talk to them.

What you get is a normal event. Tap it on the **Events** layer and you'll see the commands, and you can change any of them.` },

  { id: "door", title: "Make a door that goes both ways", minutes: 4, text: `
A door is really two events, one on each map. Forgetting the second one is how you end up stuck inside a house, so the app can make both.

1. Open the map with the building on it, tap **Edit map** and choose the **Events** layer.
2. Tap **New event**, then tap the door.
3. Choose **Door**.
4. Next to **Leads to**, tap **Choose a place**. Pick the inside map and tap the tile the player should arrive on.
5. Leave **Make the way back too** on. It works out where the exit should go, and you can move it if it guessed wrong.
6. Tap **Make and try it** and walk in and out.

For stairs, caves and doormats, use **Stairs or exit** instead. It's the same form without the door opening.` },

  { id: "trainer", title: "Make a new trainer and put them on a route", minutes: 8, text: `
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
5. Tap **Make and try it**. The walk test doesn't do battles, but it'll show you whether they notice you.` },

  { id: "new-pokemon", title: "Add your own Pokémon", minutes: 8, text: `
All you need to start is one picture of the front. The rest gets made from it, so the Pokémon works in the game straight away and you can replace things as you draw them.

1. On **Projects**, tap **Game data**. It opens on Pokémon.
2. Tap **Records**, then **+ New Pokémon**.
3. Give it a name and choose its front picture. If the background is a plain colour, it gets taken away.
4. Choose its type. **Start from** copies the stats, moves and abilities of a Pokémon that's already there, which beats filling in every box yourself.
5. If it evolves from something, turn that on and choose how.
6. Tap **Add to the game**.

The back, shinies and icon it makes are only there to get you going. The back is the front flipped around, so draw a real one when you can. They're on the **Pictures** tab, and **Draw** opens them in the sprite workshop.

Now it needs somewhere to live, so have a look at the wild Pokémon guide.` },

  { id: "wild", title: "Choose which wild Pokémon live on a map", minutes: 4, text: `
1. On **Projects**, tap **Game data** and choose **Encounters** from the list at the top.
2. Tap **Records** and choose the map. If it isn't there, use **+ Add Map**.
3. Use **+ Add encounter type…** for each way of finding them, like Land for grass, Water for surfing, or Old Rod.
4. Tap **+ Add Pokémon**, choose it, then set how common it is and its lowest and highest level.

The first number is its share, not a percentage. If you have one at 20 and one at 10, the first turns up twice as often. The app works out the actual percentage and shows it next to the number, so you don't have to make them add up to 100.

Encounters also need the right ground. If nothing shows up in your grass, the tile probably doesn't have a grass terrain tag. You can set that in **Database**, under **Tilesets**.

To check it, start a walk test, open its options and make sure **Wild Pokémon** is on. It'll tell you what you would have run into.` },

  { id: "draw", title: "Draw or fix a sprite on your phone", minutes: 6, text: `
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

Everything is drawn at half the size of the file, because Essentials shows its pixel art doubled. That's why a 192 by 192 sprite is 96 by 96 in here.` },

  { id: "make-character", title: "Make a new NPC without drawing one", minutes: 3, text: `
If you need a town full of people and you can't draw, this is the quickest way I've got. It takes the head from one character and the body from another, and puts them together for all four directions.

1. Tap **Sprites**, then **Make a character from two others**.
2. Tap **Shuffle** until something looks good, or tap **Head from** and **Body from** to choose.
3. Tap any of the colours to change it. The head and body are separate, so you can change the hair and leave the shirt alone.
4. If the head's sitting wrong, tap **Adjust the fit**.
5. Give it a name and tap **Open it to save**.
6. Fix anything that looks off, then tap **Save**. It's now with your other characters and you can choose it for any event.

It uses the sprites that are already in your game. That means the credits for those sprites still apply, so keep them in your credits list.

It works best with sprites in the same style. Long hair and big hats can leave a stray pixel or two, which is why it opens in the editor before it's saved.` },

  { id: "connect", title: "Join two routes together", minutes: 4, text: `
If you've ever worked out connection offsets by hand, you'll know why this is here. You put the maps next to each other and it works out the numbers.

1. On **Projects**, tap **World**.
2. Tap **Add a map** if one of them isn't there yet.
3. Tap a map, then **Move**, and drag it until its edge touches the other one.
4. Use the arrows to move it one tile at a time until the paths line up.
5. Tap **Put here**. That saves it.
6. Tap a map and then **Walk here** to make sure you can cross.

If the player stops at the edge, it's nearly always a tile on the other side that can't be walked on.` },

  { id: "play", title: "Play your game on your phone", minutes: 5, text: `
**Walk test** and **Play the game** are two different things. Walk test is quick and it's built in, but there are no battles or menus. Play the game runs the actual game.

On Android you need [JoiPlay](https://joiplay.cyou) and its RPG Maker plugin. It's a separate app, it's free, and I didn't make it.

1. Install JoiPlay and its RPG Maker plugin, and let it see your files.
2. In your project, tap **Play the game**.
3. Start from **Title screen**, or tap **A place I choose** and pick any tile.
4. If you choose a place, you can also set the party, the bag, your badges, and which switches are on. That's how you test the eighth gym without playing through the first seven.
5. Tap **Play in JoiPlay**. The first time, you have to add the game in JoiPlay yourself. Tap + there and choose \`Game.exe\` from the folder the app tells you.
6. Wait for it to load. The first time is slow because the game has to read all of its data.

It always runs a copy, so nothing you do in there changes your project.

In the web app, you get the copy as a ZIP. Unpack it on your computer and run it there. JoiPlay hasn't been tested on many phones yet, so if it doesn't work on yours, please report it from **Settings**.` },

  { id: "fix-text", title: "Fix typos, or translate your game", minutes: 5, text: `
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

Make a save point first if you're translating the whole game.` },

  { id: "undo-mess", title: "Go back after you've broken something", minutes: 3, text: `
It happens. Save points are for when **Undo** isn't enough.

1. Before you try something big, tap **Save points** on **Projects**.
2. Give it a name you'll recognise and tap **Make one**.
3. If it goes wrong, open **Save points** again and tap the one you want. It lists what would change.
4. Tap **Go back to this**.

The app also makes one by itself when you open a project that has changed since last time.

Save points don't include pictures or sounds, because those would take up a heap of room. They're also kept inside the app, so they don't replace a proper backup. Export a ZIP now and then and put it somewhere else.` },
];
