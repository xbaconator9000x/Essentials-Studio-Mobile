import type { Page } from "./pages";

/** One job each, from start to finish. Words between ** are what the app calls it, and a test checks that it still does.
 * scripts/manual-guides.mjs does what each one says and takes its screenshots. */
const START: readonly Page[] = [
  { id: "first-changes", title: "Import a game and make your first change", minutes: 5, text: `
Start here if you've just installed it. You'll bring your game in, change one thing and get it back out, so you know the whole loop works before you put any real time into it.

1. On your computer, find your project folder. It's the one with \`Data\` and \`Graphics\` in it. Zip the whole folder and get the ZIP onto your phone.
2. In the app, tap **Import Essentials Project ZIP** and choose it. Big games take a minute.
3. Tap **Maps** at the bottom, then the map's name at the top to choose a different map.
4. Maps open view only so you don't paint on something by accident. Tap **Edit map**.
5. Tap **Tiles**, tap the tile you want, then close the tiles and tap the map to paint it.
6. Tap **Save**.
7. Tap **Export ZIP** and choose where it goes. This is the one you take back to your computer.

![Maps is at the bottom](first-changes-home)

![One path tile painted, and the Save button](first-changes-painted)

Your original ZIP never gets touched, so if you don't like what you did, you can import it again and start over.

If you only remember one thing, it's that Save keeps your work in the app and Export ZIP gets it out. You need both.` },

  { id: "make-it-yours", title: "Make the project your own", minutes: 5, text: `
A fresh copy of Essentials is a demo with somebody else's name on it. These are the things to change before you build anything.

1. On **Projects**, tap **Database** and choose **System** from the list at the top.
2. Tap **Rename the game…** and type your title. Do this one early, because the game keeps its save files under that name.
3. Under **Where the game starts**, tap **Choose on the map…**. Pick the map, tap the tile, then tap **Use**.
4. Tap **Save**.

![The System screen, with the button for changing the name of the game](make-it-yours-system)

![Choosing the tile the player starts on](make-it-yours-start)

The rest is in **Game data**, under **Settings**:

- **Start Money** is what the player begins with.
- The player characters are there too, with the pictures they walk, run and surf with.
- **Where the player wakes up after losing** is not the start of the game. It's where they end up if they lose before they've healed at a Pokémon Center.

The demo maps can go whenever you like, but don't delete one until nothing leads to it. Tap **Check** after you've deleted a few and it'll list any door that goes nowhere.` },

  { id: "player", title: "Change what the player looks like", minutes: 5, text: `
Each choice of player is one entry in the settings, with a picture for everything they can do.

1. Get your pictures into the game first. They go in **Art and sound** under **Characters**, and each one is four steps across and four directions down.
2. On **Projects**, tap **Game data** and choose **Settings**.
3. Scroll down to the player you want to change.
4. Tap **Walk Charset** and choose the picture for walking.
5. Do the same for **Run**, **Cycle**, **Surf** and the rest. If you leave one empty, the game uses the walking one.
6. Tap **Save**.

![Choosing the walking picture](player-choose)

![Player 2, with a picture for each thing she can do](player-pictures)

**Trainer Type** decides what they look like on the trainer card and when they throw a ball in battle. Those pictures belong to the trainer type, under **Trainers**.

Use **+ Add Player Character** for a third one. The number matters, because that's how your opening picks who the player is. [That's the next guide](#opening).

A save you already have keeps the player it was made with, so start a new game to check.` },

  { id: "opening", title: "Make the opening of your game", minutes: 10, text: `
The opening is a small map with one event on it. The game starts there, the event runs by itself, and then it sends the player to their bedroom.

1. On **Projects**, tap **New map** and call it something like Opening. It can stay empty.
2. Tap **Edit map**, choose the **Events** layer, tap **New event** and then any tile. Choose **Blank event**.
3. Tap **Properties**, scroll to **Trigger** and choose Autorun.
4. Go back to **Commands** and add a **Show Text** for your welcome.
5. Tap **+ Insert**, then **Recipes**, then **Who the player is**. It asks which character they are, then lets them type a name.
6. Tap **+ Add command** and choose **Transfer Player**. Tap **Choose on map** and pick where they wake up.
7. Tap **Done**, then **Save & close**.

![The event runs as soon as the game starts](opening-trigger)

![Choosing a character and a name](opening-who)

![Off to their bedroom](opening-transfer)

Now make the game start there. In **Database**, under **System**, set **Where the game starts** to your new map and tap **Save**.

![The game starts on the Opening map](opening-start)

Always finish with the transfer. An Autorun event goes again and again until the player leaves the map or something turns it off, so without it they'd never get out.

The player can't run and doesn't have a Pokédex until you say so. When someone gives them those, add a **Script** command to that event. For v20 and newer it's \`$player.has_running_shoes = true\` and \`$player.has_pokedex = true\`.` },

  { id: "play", title: "Play your game on your phone", minutes: 5, text: `
**Walk test** and **Play the game** are two different things. Walk test is quick and it's built in, but there are no battles or menus. Play the game runs the actual game.

On Android you need [JoiPlay](https://joiplay.cyou) and its RPG Maker plugin. It's a separate app, it's free, and I didn't make it.

1. Install JoiPlay and its RPG Maker plugin, and let it see your files.
2. In your project, tap **Play the game**.
3. Start from **Title screen**, or tap **A place I choose** and pick any tile.
4. If you choose a place, you can also set the party, the bag, your badges, and which switches are on. That's how you test the eighth gym without playing through the first seven.
5. Tap **Play in JoiPlay**. The first time, you have to add the game in JoiPlay yourself. Tap + there and choose \`Game.exe\` from the folder the app tells you.
6. Wait for it to load. The first time is slow because the game has to read all of its data.

![Starting from a place you choose](play-place)

It always runs a copy, so nothing you do in there changes your project.

In the web app, you get the copy as a ZIP. Unpack it on your computer and run it there. JoiPlay hasn't been tested on many phones yet, so if it doesn't work on yours, please report it from **Settings**.` },

  { id: "undo-mess", title: "Go back after you've broken something", minutes: 3, text: `
It happens. Save points are for when **Undo** isn't enough.

1. Before you try something big, tap **Save points** on **Projects**.
2. Give it a name you'll recognise and tap **Make one**.
3. If it goes wrong, open **Save points** again and tap the one you want. It lists what would change.
4. Tap **Go back to this**.

![The save point, and what's changed since](undo-mess-back)

The app also makes one by itself when you open a project that has changed since last time.

Save points don't include pictures or sounds, because those would take up a heap of room. They're also kept inside the app, so they don't replace a proper backup. Export a ZIP now and then and put it somewhere else.` },
];

const MAPS: readonly Page[] = [
  { id: "paint-map", title: "Paint a map, and save a house as a stamp", minutes: 6, text: `
Painting one tile at a time is fine for paths. For trees and houses it gets old pretty quickly, so that's what stamps are for.

1. Open the map and tap **Edit map**.
2. Choose a layer along the top. Ground goes on 1, and things that sit on the ground go on 2 or 3.
3. Tap **Tiles** and pick a tile. Drag across a few if you want to paint them together.
4. Paint with one finger. Use two fingers to move the map or zoom in.
5. To cover a big area, use **Fill**, or **Rect** for a box. **Rect** is under **More**.

![Select is under More](paint-map-more)

Now for the stamp:

1. Tap **More**, then **Select**, and drag a box around a house that's already on your map.
2. Tap **Stamp**, give it a name, then **Save stamp**.
3. Tap the map wherever you want another one. The bottom of the stamp goes on the tile you tap.

![The house picked out, ready to keep as a stamp](paint-map-select)

A stamp takes every layer with it, so the roof still goes over the player. They're also under **Stamps** later on, along with pieces the app found repeated on your maps.

**Undo** goes back as many steps as you need, so don't be too careful.` },

  { id: "new-route", title: "Build a new route from nothing", minutes: 10, text: `
Do the ground first, then the edges, then the grass. If you start with the details you'll only end up painting over them.

1. On **Projects**, tap **New map**. Give it a name and a size, and choose the tileset it uses.
2. Tap **Create**. The new map opens by itself. Tap **Edit map**.
3. On layer 1, pick your grass from **Tiles**, tap **Fill**, then tap the map.
4. Pick a path tile, then tap **More** and **Rect**, and drag out the path.
5. Do the same with your tall grass.
6. Go to layer 2 and put trees down both sides. Trees go on layer 2 so the ground still shows around them.
7. Tap **Save**.

![Giving the new map a name, size and tileset](new-route-create)

![Trees on layer 2, with the ground underneath faded out](new-route-painted)

The player can walk off any edge you leave open, and if there's no map there they'll just stop. So either block it or [join another map to it](#connect).

The route still needs a few things before it's a route:

- Its wild Pokémon, which is [its own guide](#wild).
- An entry in **Game data** under **World**. Use **+ Add Map** there, then tick **Outdoors** and **Show area name on entry**.
- Some music. [That's here](#music).` },

  { id: "tileset", title: "Add a tileset and set what blocks the player", minutes: 10, text: `
A tileset is a picture, plus a list of what each tile in it does. The second half is the part that gets forgotten, and it's why people can walk through your brand new trees.

The picture has to be 256 pixels wide. That's eight tiles of 32 by 32. It can be as tall as you need.

1. On **Projects**, tap **Art and sound**, then **Tilesets**, then **Add**, and choose the picture.
2. Go to **Database** and choose **Tilesets**.
3. Tap **+ New**, give it a name, then choose your picture next to **Tileset**.
4. With **Passage** chosen, tap every tile the player shouldn't be able to walk on. O means they can and X means they can't.
5. Tap **Save**.

![The new picture in the Tilesets folder](tileset-added)

![Water, a rock and a tree set so they can't be walked on](tileset-passage)

![Water chosen from the list, then tapped onto the water](tileset-terrain)

The other buttons are worth knowing:

- **Priority** puts a tile over the player's head. Treetops and roofs need at least 1, and it goes up the further the tile is from the ground.
- **Terrain Tag** tells the game what the ground is. Choose something from the list, like Water, then tap every tile that is one.
- **Bush Flag** hides the player's feet, so it goes with tall grass.
- **Counter Flag** lets the player talk across it, like a shop counter.

Now it's in the list when you make a new map. For one you already have, press and hold it on **Projects** and open **Properties...**. Be careful with that though, because every tile on the map will turn into whatever is in the same spot in the new picture.` },

  { id: "door", title: "Make a door that goes both ways", minutes: 4, text: `
A door is really two events, one on each map. Forgetting the second one is how you end up stuck inside a house, so the app can make both.

1. Open the map with the building on it, tap **Edit map** and choose the **Events** layer.
2. Tap **New event**, then tap the door.
3. Choose **Door**.
4. Next to **Leads to**, tap **Choose a place**. Pick the inside map and tap the tile the player should arrive on.
5. Leave **Make the way back too** on. It works out where the exit should go, and you can move it if it guessed wrong.
6. Tap **Make and try it** and walk in and out.

![Picking the tile inside the house](door-where)

![The door, and the way back it worked out](door-form)

For stairs, caves and doormats, use **Stairs or exit** instead. It's the same form without the door opening.` },

  { id: "connect", title: "Join two routes together", minutes: 4, text: `
If you've ever worked out connection offsets by hand, you'll know why this is here. You put the maps next to each other and it works out the numbers.

1. On **Projects**, tap **World**.
2. Tap **Add a map** if one of them isn't there yet.
3. Tap a map, then **Move**, and drag it until its edge touches the other one.
4. Use the arrows to move it one tile at a time until the paths line up.
5. Tap **Put here**. That saves it.
6. Tap a map and then **Walk here** to make sure you can cross.

![Lining up River Trail with the town](connect-move)

If the player stops at the edge, it's nearly always a tile on the other side that can't be walked on.` },

  { id: "music", title: "Give a map music", minutes: 3, text: `
First get the song into the game, if it isn't there already:

1. On **Projects**, tap **Art and sound**, then **Music**, then **Add**. OGG is the best choice because it loops cleanly.

Then put it on the map:

1. On **Projects**, tap the three dots next to the map and choose **Properties...**.
2. Turn on **Auto-Play BGM**, then tap **File**.
3. Tap the play button next to a song to hear it. Tap its name to use it.
4. Tap **OK**.

![Picking a song. The blue button plays it](music-choose)

![The song chosen for Route 1](music-map)

If you go between two maps with the same song, it keeps playing and doesn't start over. That's why a town and the houses in it usually share one.

Battle music works differently. What the whole game uses is in **Game data** under **Settings**. If you want one route to have its own, choose the map under **World** and set **Wild battle music** or **Trainer battle music** there.` },

  { id: "town-map", title: "Put places on the town map, and let the player fly", minutes: 6, text: `
There are two sides to this. The town map needs to know where a place is, and the place needs to know where it is on the town map.

1. On **Projects**, tap **Game data** and choose **Town map**.
2. Tap a square, then **Name this square**, and type the name.
3. If it covers a few squares, tap **Same name on more squares** and drag over them.
4. For a town, tap the box under **Fly takes you to**. Choose the map and tap the tile outside the Pokémon Center.
5. Tap **Save**.

![A new square with a name](town-map-square)

![Choosing where Fly lands](town-map-fly)

Now the other half:

1. Choose **World** from the list at the top.
2. Tap **Records** and choose the map.
3. Tap **Region Map**, then tap the square you just named.
4. Tap **Save**.

![Telling the game where the map is](town-map-where)

Without that, the player has no marker when they open the town map there. Remember to do it for caves and houses as well, or the marker will vanish when they walk inside.

The player can only fly somewhere they've already been. They also need a Pokémon that knows Fly, whichever badge your game asks for, and to be standing outdoors.` },

  { id: "map-feel", title: "Dark caves, rain and other map settings", minutes: 4, text: `
None of this is on the map itself. It's in the game data, and each map has its own page.

1. On **Projects**, tap **Game data** and choose **World** from the list at the top.
2. Tap **Records** and choose the map. If it isn't there, pick it at the bottom and tap **+ Add Map**.

For a dark cave:

1. Tick **Dark (needs Flash)**.
2. Set **Environment** to Cave. That changes the battles, including which moves and balls do something different there.

![A cave that needs Flash](map-feel-cave)

For rain:

1. Choose it under **Weather**.
2. Set **Weather chance (%)**. The game rolls for it when the player walks in, so 100 means it always rains.

![Rain on River Trail, every time](map-feel-weather)

Tick **Outdoors** for anything under the sky. It's what makes the day and night colours work, and the player can't use Fly without it. Don't tick it for a cave or a house.` },
];

const PEOPLE: readonly Page[] = [
  { id: "person", title: "Add a person who gives an item", minutes: 4, text: `
You can build this out of event commands if you want to, but there's no need. The form writes the same event for you.

1. Open the map, tap **Edit map**, then choose the **Events** layer.
2. Tap **New event**, then tap the tile they should stand on.
3. Choose **Person**.
4. Choose their picture and which way they face, then write what they say. Each line is its own message box.
5. Under **Gives**, choose the item and how many.
6. Fill in **Says afterwards**. That's what they say every time after they've handed it over.
7. Tap **Make it**, or **Make and try it** to go straight into a walk test and talk to them.

![New event is at the bottom once you're on the Events layer](person-new)

![A person who gives you a Potion, once](person-form)

What you get is a normal event. Tap it on the **Events** layer and you'll see the commands, and you can change any of them.` },

  { id: "talking", title: "Make dialogue look right", minutes: 5, text: `
A message box fits two lines. If someone has more to say than that, give them more boxes, not a longer one.

1. Open the map, tap **Edit map**, choose the **Events** layer and tap the person.
2. Tap the pencil next to **Show Text**.
3. Write what they say. The buttons underneath put things in for you, like the player's name or a pause.
4. To colour a word, tap **Red** or **Blue**, write it, then tap **Normal colour**. If you leave that last one out, the rest of the message stays coloured.
5. Tap **OK**, then **Save & close**.

![A message with the player's name and a red word in it](talking-text)

To ask the player something, tap **+ Insert**, then **Recipes**, and choose **Yes or no question**. You write the question and both answers, and it makes the branches for you. For more than two answers, use **Show Choices** under **Commands**.

The codes only turn into something in the game or in a walk test. So \\PN is meant to look like that while you're editing.` },

  { id: "switches", title: "Make people say something different later", minutes: 6, text: `
An event can have more than one page, and the game uses the last page whose conditions are met. So you put what they say now on page 1, and what they say later on page 2 with a switch on it.

1. Make a person who says the first thing. [There's a guide for that](#person).
2. Tap them on the **Events** layer, then tap the three dots and **Duplicate**. Now you have a page 2 with the same person on it.
3. Tap **Properties**, turn on **Switch 1**, and choose the switch.
4. Go back to **Commands** and change what they say.
5. Tap **Save & close**.

![The page buttons. Duplicate copies the page you're on](switches-pages)

![Page 2 only runs once the switch is on](switches-switch)

Something has to turn that switch on, and that can be anywhere in the game. Add **Control Switches** to an event and choose the same one. A gym leader can also do it when they lose.

If it's only about this one person, like something they say the first time and never again, you don't need a switch. Use **First time only** under **Recipes**.

Give your switches proper names. You will not remember what number 64 was for.` },

  { id: "guard", title: "Block the road until something happens", minutes: 6, text: `
This is the guard who won't let you out of town until you've done something. He's really just standing in a gap, and a switch gets rid of him.

1. Open the map, tap **Edit map** and choose the **Events** layer.
2. Tap **New event**, then tap a tile in a gap the player can't walk around.
3. Choose **Blocks the way** and write what he says.
4. Leave it on **Once a switch is on**, tap **+ New switch** and name it after what the player has to do.
5. Tap **Make it**.

![A guard who waits for the player to meet the Professor](guard-form)

Now something needs to turn it on:

1. Tap the person who matters, and tap **+ Add command** at the end of their commands.
2. Choose **Control Switches**, then tap the switch and choose yours.
3. Tap **Done**, then **Save & close**.

![Turning the switch on after talking to someone](guard-on)

If you only care about badges, choose **With enough badges** and set how many. You don't need a switch for that. The player talks to him, and he leaves if they have enough.

Use **Make and try it**, then try to walk around him. It's nearly always one tile you forgot.` },

  { id: "cutscene", title: "Make a scene where someone walks up to you", minutes: 8, text: `
In RPG Maker, the scene isn't on the person. It's on the tile the player steps on, and it tells the person what to do. That's the trick to nearly every cutscene, and the app sets up both halves for you.

1. Open the map, tap **Events layer**, then **New event**.
2. Tap the tile where it should start, then choose **Scene**.
3. Choose their picture, then tap **Choose a tile** and pick where they stand. Don't leave a sign or a fence in the way, because they can't walk around it.
4. If the path is more than one tile wide, set **Tiles that start it** to cover all of it. Otherwise the player can walk right past.
5. Write what they say. Each line is its own message box.
6. Under **Then**, choose whether they walk off or stay.
7. Tap **Make and try it**.

![Everything about the scene is on one form](cutscene-form)

![It starts on any of these tiles, and they only walk off once](cutscene-after)

It only happens once. They can battle the player or give them something first as well. If the bag is full, it'll happen again next time, so nobody misses out on the item.

If something else needs to know it's over, like [someone blocking the road](#guard), use **Switch to turn on**.

## If you want it to do more

What you've made are two normal events, so you can open either one and change it. The one on the ground has the commands. Tap **+ Insert**, then **Recipes**, and look under Scenes for **Surprise**, **Walk somewhere** and **Pokémon cry**.

To start it as soon as the player arrives, choose **When the map opens** instead. That's the one you want inside a building.` },

  { id: "counting", title: "Count things, like finding three berries", minutes: 7, text: `
A switch can only be on or off. If you need to know how many, you need a number the game remembers. RPG Maker calls those variables.

First, make the things to find:

1. Put an item on the map. Choose **Item** when you make the event, then choose the item.
2. Under **Adds 1 to a count**, tap **+ New count** and give it a name.
3. Tap **Make it**.
4. Do the same for the others, but tap **None** there and choose the count you already made.

![Each berry adds 1 when it's picked up](counting-add)

It only counts once it's in the bag. If the bag is full, the berry stays there and the number doesn't change.

Then make someone check it:

1. Make a **Blank event** for them, and choose their picture under **Properties**.
2. Go back to **Commands**, tap **+ Insert**, then **Recipes**, then **Check a count**.
3. Choose your count and set how many is enough.
4. Write what they say with enough and without.
5. Tap **Add to event**, then **Save & close**.

![Three or more is enough](counting-check)

Write \`{count}\` in either message and the game shows the number so far.

If you want to count something else, like people you've talked to, use **Add to a count** from the same list. Put it somewhere that only runs once, or the player can talk to the same person three times.` },

  { id: "reuse", title: "Use the same event in lots of places", minutes: 4, text: `
If ten bus stops all do the same thing, don't make it ten times. Make a common event once and have the others run it. Then when you want to change it, you change it once.

1. On **Projects**, tap **Database** and choose **Common Events**.
2. Tap **+ New** and give it a name.
3. Leave **Trigger** on None, so it only runs when something asks for it.
4. Add the commands, the same way you would in any event, then tap **Save**.

![A common event for a bus stop](reuse-common)

Then wherever you want it:

1. Make an event on the map and tap **+ Insert**.
2. Search for common and choose **Call Common Event**.
3. Choose yours and tap **Done**.

![Each bus stop just runs the same one](reuse-call)

Common events don't have self switches, because they don't belong to one place on a map. If something should only happen once, either keep that part in the event itself or use a normal switch.

If you only want a copy to start from, and you'll change each one, use **Save for later** instead. Those turn up under **Yours**.` },

  { id: "town-services", title: "Make a Pokémon Center and a shop", minutes: 8, text: `
Both are inside maps with a couple of people in them. Make the map first, then [put a door on it](#door).

1. Open the inside map, tap **Edit map** and choose the **Events** layer.
2. Tap **New event**, tap the tile behind the counter, and choose **Nurse**.
3. Tap **Make it**. She offers to heal, and the player comes back here if they lose a battle.
4. Do the same with **Storage PC**, on the tile with the computer.
5. For the shop, choose **Shop** and use **+ Add an item** for everything it sells.

![The nurse](town-services-nurse)

![A shop that sells two things](town-services-shop)

If there's a counter between her and the player, its tile needs the **Counter Flag**, or they can't talk to her over it. That's in **Database**, under **Tilesets**.

There's one more thing, and it's for the move Teleport. In **Game data** under **World**, choose the map inside the Pokémon Center and find **Where Teleport takes you**. Choose the tile outside, in front of the door.

Prices aren't set in the shop. They belong to the item, so if you change what a Potion costs, it changes in every shop.` },

  { id: "starter", title: "Let the player choose a starter", minutes: 6, text: `
Three balls on a table, and you only get one. What makes that work is one switch that all three share.

1. Open the map, tap **Edit map** and choose the **Events** layer.
2. Tap **New event**, tap the tile for the first ball, and choose **Starter Pokémon**.
3. Choose the Pokémon and its level.
4. Under **Switch they all share**, tap **+ New switch**. The name it suggests is fine.
5. Tap **Make it**.
6. Do the second and third ones the same way, but choose the switch you already made.

![Making the switch for the first one](starter-switch)

![The first starter, ready to go](starter-form)

When the player takes one, its ball disappears and the other two say to leave them alone.

You can use that switch for everything that comes next. Put it on a guard so nobody leaves town without a Pokémon, or on page 2 of the Professor so he stops asking them to choose.` },

  { id: "special-pokemon", title: "Legendaries, gifts and trades", minutes: 6, text: `
These all start the same way. Open the map, tap **Edit map**, choose the **Events** layer, tap **New event** and then the tile.

For a legendary standing in a cave:

1. Choose **Wild Pokémon**.
2. Choose the Pokémon and its level, and give it a picture so the player can see it.
3. Tap **Make it**. It disappears after the battle, whether they catch it or knock it out.

![A level 50 Mewtwo waiting in a cave](special-pokemon-wild)

For someone who gives you one, choose **Gift Pokémon**. They ask first, and they only count it as given once the player has actually got it.

For a trade:

1. Make the person, then open them and delete what they say.
2. Tap **+ Insert**, then **Recipes**, then **Trade Pokémon**.
3. Choose what they want and what they give. Fill in the nickname and the trader's name, because both of those stay on the Pokémon.
4. Tap **Add to event**, then **Save & close**.

![Swapping a Pidgey for an Eevee](special-pokemon-trade)

If you don't want the player to run from your legendary, or to black out if they lose, use the **Wild battle** recipe instead. It has boxes for both.` },

  { id: "obstacles", title: "Trees to cut, rocks to smash and boulders to push", minutes: 4, text: `
Essentials already knows how these work. The event only needs the right name and the right command, and the forms do both.

1. Open the map, tap **Edit map** and choose the **Events** layer.
2. Tap **New event**, then tap the tile.
3. Choose **Small tree** for Cut, **Cracked rock** for Rock Smash, or **Boulder** for Strength.
4. Tap **Make it**.

![A boulder, a small tree, a cracked rock and a berry patch on Route 1](obstacles-map)

Trees and rocks come back when the player leaves and returns. So don't use one to block something the player only needs to get past once. Use [a guard](#guard) for that.

A boulder needs somewhere to go. Leave enough room behind it, and make sure the player can't push it into a spot where they'd be stuck.

**Berry patch** is in the same list. It starts empty, and the player plants whatever they like in it.

By default the player needs the right badge before they can use these moves outside of battle. Which badge goes with which move is in the game's settings script.` },
];

const BATTLES: readonly Page[] = [
  { id: "new-pokemon", title: "Add your own Pokémon", minutes: 8, text: `
All you need to start is one picture of the front. The rest gets made from it, so the Pokémon works in the game straight away and you can replace things as you draw them.

1. On **Projects**, tap **Game data**. It opens on Pokémon.
2. Tap **Records**, then **+ New Pokémon**.
3. Give it a name and choose its front picture. If the background is a plain colour, it gets taken away.
4. Choose its type. **Start from** copies the stats, moves and abilities of a Pokémon that's already there, which beats filling in every box yourself.
5. If it evolves from something, turn that on and choose how.
6. Tap **Add to the game**.

![One picture chosen, and the rest made from it](new-pokemon-new)

The back, shinies and icon it makes are only there to get you going. The back is the front flipped around, so draw a real one when you can. They're on the **Pictures** tab, and **Draw** opens them in the sprite workshop.

Now it needs somewhere to live, so have a look at the wild Pokémon guide.` },

  { id: "evolve", title: "Change how a Pokémon evolves, and what it learns", minutes: 5, text: `
1. On **Projects**, tap **Game data**. It opens on Pokémon.
2. Tap **Records** and choose the one that evolves, not the one it turns into.
3. Tap **Evolve**, then **+ Add Evolution**.
4. Choose what it evolves into, then the method.
5. Fill in the last box. It changes to suit the method, so Level wants a number and Item gives you a list of items.
6. Tap **Save**.

![A second way to evolve, with a Leaf Stone](evolve-add)

You can add more than one. If two of them could happen at the same time, the game uses the first one on the list.

Its moves are on the **Moves** tab. Change a level or tap a move to choose a different one. A move at level 0 is learned when it evolves into that Pokémon.

![Leafage at level 5](evolve-moves)

TMs and move tutors are somewhere else. They're both under **TMs and tutor moves** on the **Base** tab. If you want to give one move to lots of Pokémon, [it's quicker from the move](#make-move).

A Pokémon that's already in someone's party keeps the moves it has. So if you're testing this, get a new one.` },

  { id: "wild", title: "Choose which wild Pokémon live on a map", minutes: 4, text: `
1. On **Projects**, tap **Game data** and choose **Encounters** from the list at the top.
2. Tap **Records** and choose the map. If it isn't there, use **+ Add Map**.
3. Use **+ Add encounter type…** for each way of finding them, like Land for grass, Water for surfing, or Old Rod.
4. Tap **+ Add Pokémon**, choose it, then set how common it is and its lowest and highest level.

![Eevee added as the rare one on Route 1](wild-list)

The first number is its share, not a percentage. If you have one at 20 and one at 10, the first turns up twice as often. The app works out the actual percentage and shows it next to the number, so you don't have to make them add up to 100.

Encounters also need the right ground. If nothing shows up in your grass, the tile probably doesn't have a grass terrain tag. You can set that in **Database**, under **Tilesets**.

To check it, start a walk test, open its options and make sure **Wild Pokémon** is on. It'll tell you what you would have run into.` },

  { id: "trainer", title: "Make a new trainer and put them on a route", minutes: 8, text: `
There are two halves to this. The trainer and their team live in the game data, and the event on the map just points to them.

First, the trainer:

1. On **Projects**, tap **Game data**, then choose **Trainers** from the list at the top.
2. Tap **Records**, then **+ New trainer**.
3. Give them a name. Use **Existing kind** for something like a Camper that's already in your game, or **New kind** to make your own and choose its pictures.
4. Tap **Add Pokémon** and build the team. You'll see what each one knows at that level, and what the whole team is weak to.
5. Write what they say when they lose, then tap **Add to the game**.

![A new trainer with one Pokémon](trainer-team)

Then put them on the map:

1. Open the map, tap **Edit map** and choose the **Events** layer.
2. Tap **New event**, tap the tile, and choose **Trainer**.
3. Choose the trainer you just made.
4. Choose how far away they can spot the player, and what they say before and after.
5. Tap **Make and try it**. The walk test doesn't do battles, but it'll show you whether they notice you.

![Putting her on the map](trainer-event)` },

  { id: "gym-leader", title: "Make a gym leader who gives a badge", minutes: 7, text: `
A gym leader is a trainer who does a few more things when they lose. The form covers all of them.

1. Make the trainer and their team first. [That's in this guide](#trainer). You can also use one that's already there.
2. On the gym's map, tap **New event** on the **Events** layer, tap the tile, and choose **Gym leader**.
3. Choose the trainer, then write what they say before and after the battle.
4. Name the badge, and set its number. The number is its place on the trainer card, so the first gym is 1.
5. If they give a TM as well, choose it under **Gives as well**.
6. Under **Switch to turn on**, make a switch if anything else in the game is waiting for this battle.
7. Tap **Make it**.

![The leader, what they say, and the badge](gym-leader-form)

![The TM, and the switch that other events can wait for](gym-leader-switch)

The badges have pictures in the game's own files, and they're in the same order as the numbers. Look for the trainer card pictures in **Art and sound** when you're ready to draw your own.

To check the battle itself you need **Play the game**. In a walk test you just choose whether you won.` },

  { id: "make-move", title: "Make a new move, and a TM for it", minutes: 8, text: `
What a move does comes from its function code, and that points to a piece of script. You don't have to write one. You can borrow it from a move that already does what you want.

1. On **Projects**, tap **Game data** and choose **Moves**.
2. Tap **Records**, then **+ Add**.
3. Give it a name. The internal ID fills itself in.
4. Set the type, category, power and accuracy.
5. Tap **Same effect as another move…** and choose one. It copies the effect, its chance and who it can hit. If it should only do damage, skip this.
6. If the user touches the target, tap **Add a flag…** and choose Contact.
7. Write a description and tap **Save**.

![A new move with its type and power](make-move-new)

![After copying the effect of Mud Shot, which always lowers Speed](make-move-effect)

Now the TM:

1. Choose **Items** from the list at the top, tap **Records**, then **+ Add**.
2. Name it. Essentials goes up to TM100 already, so start at TM101.
3. Set **Pocket** to TMs & HMs and **Used outside battle** to Teaches a move (TM).
4. Choose your move under **Move (TM/HM/TR)** and tap **Save**.

![A TM for the new move](make-move-tm)

Nobody can learn it yet. So while you're there:

1. Tap **Who can learn it…**
2. Tick each Pokémon that should. To do a whole type at once, search for the type and tap the button that ticks all of them.
3. Save it.

![Every Ground type, in one go](make-move-learn)

Move tutors use the same list, so you only have to do it once. If a Pokémon should learn it by levelling up, that's on its own **Moves** tab.

It also needs an animation, or the game will use a plain one for its type.` },

  { id: "make-item", title: "Make a new item", minutes: 5, text: `
There are two kinds of items. Some are only there so the game can check whether you have them, which is what this guide is for. Others [do something when you use them](#item-effect).

Say you want a letter to deliver:

1. On **Projects**, tap **Game data** and choose **Items**.
2. Tap **Records**, then **+ Add**.
3. Give it a name and a description.
4. Set **Pocket** to Key Items.
5. Under **Flags**, tap **Add a flag…** and choose KeyItem, so it can't be sold or thrown away.
6. Tap **Save**.

![A key item](make-item-new)

Then somebody has to want it:

1. Open the person it's for, tap **+ Insert**, then **Recipes**, then **Wants an item**.
2. Choose the item, and write what they say with it and without it.
3. Tap **Add to event**, then **Save & close**.

![Someone who takes the letter if you have it](make-item-wants)

Its picture goes in **Art and sound**, under **Item icons**. It's 48 by 48, and its name is the item's ID.

If you want it to do something when the player uses it, like a better Potion, [that's the next guide](#item-effect).` },

  { id: "item-effect", title: "Make an item that does something", minutes: 8, text: `
If an item only needs to be in the bag, [this is the guide you want](#make-item). This one is for items that do something when they're used.

Start the same way for all of them. On **Projects**, tap **Game data**, choose **Items**, tap **Records**, then **+ Add**, and give it a name.

For a potion of your own:

1. Set **Pocket** to Medicine and give it a **Buy Price**.
2. Under **What it does**, choose **Restores HP**.
3. Set how much under **HP restored**, then tap **Save**.

![A potion that restores 75 HP](item-effect-heals)

For something that works like an item you already have:

1. Choose **The same as another item**.
2. Tap **Works like** and choose it. How it can be used and its flags come along too.
3. Change the name, price and description to suit, then tap **Save**.

![A ball that catches as well as an Ultra Ball](item-effect-like)

That works for potions, Poké Balls, berries, repels and most held items.

For a new evolution stone:

1. Set **Used outside battle** to On a Pokémon.
2. Under **Flags**, tap **Add a flag…** and choose EvolutionStone.
3. Tap **Save**, then [set up who evolves with it](#evolve).

![An evolution stone only needs a flag](item-effect-stone)

The flag is all a stone needs. The evolutions themselves are on the Pokémon, not on the item.

Anything that does a completely new thing still needs a script. What you make here is kept in the Essentials Studio effects plugin, so use **Play the game** to test it. A walk test doesn't have a bag.` },

  { id: "ability", title: "Make a new ability", minutes: 6, text: `
An ability is a name and a description, plus something in the scripts that makes it work. People usually get the first half done and wonder why nothing happens. The app can do the second half for the common ones.

1. On **Projects**, tap **Game data** and choose **Abilities**.
2. Tap **Records**, then **+ Add**. Give it a name and a description.
3. Under **What it does**, choose what you want.
4. Tap **Save**, then give the ability to some Pokémon on their **Base** tab.

There are three to choose from:

- **Powers up moves of a type** makes them do half as much damage again. Tick the box underneath if it should only work on low HP, like Blaze does.
- **Heals from moves of a type** works like Water Absorb, for any type you choose.
- **The same as another ability** copies one that's already in the game.

![Sea Legs powers up Water moves](ability-boosts)

![Hover does whatever Levitate does](ability-like)

What you choose goes into a plugin called Essentials Studio effects, and the game sets it up the next time you playtest. Leave the other abilities on **Only what the game's scripts say**, because they already work.

## If it needs to do something else

Then it needs a bit of script. Leave **What it does** alone for that one.

1. On **Projects**, tap **Scripts**, then the magnifying glass. Search for an ability that's close, with a colon in front, like \`:STEELWORKER\`.
2. Read how that one is written.
3. Go back to the list and tap **+**. Call the new script something like My abilities.
4. Write yours in it, then tap **Save**.

This one is for v21.1. It doubles the damage while the Pokémon has 1 HP left: \`Battle::AbilityEffects::DamageCalcFromUser.add(:LASTSTAND, proc { |ability, user, target, move, mults, power, type| mults[:attack_multiplier] *= 2 if user.hp == 1 })\`

![The script for an ability called Last Stand](ability-script)

Keep your code in a script of its own. If you change the ones that came with Essentials, you'll have to do it all again when you update.` },

  { id: "new-type", title: "Add a new type", minutes: 7, text: `
The chart is the easy part. What people forget is the pictures, so the game shows a blank space where the name should be. The app can draw those for you.

1. On **Projects**, tap **Game data** and choose **Types**.
2. Tap **Records**, then **+ Add Type**, and give it a name.
3. Tap **Make a label…**, choose a colour, then **Add it to the pictures**.
4. Under **Weaknesses**, **Resistances** and **Immunities**, tap the types that go in each.
5. Tap **Save**.

![Choosing a colour for the label](new-type-new)

![The finished label, the way the game shows it](new-type-made)

Those three lists are about attacks coming in. If Dark is under **Weaknesses** for Cosmic, then Dark moves do double damage to Cosmic Pokémon.

If you stop there, your own moves hit everything for normal damage. So do the other half:

1. Scroll down to **Type chart**. Your type is already in view.
2. Go along its row and tap a square to change it. It goes from normal to double, then half, then none.
3. Tap **Save**.

![Cosmic moves now do double damage to Psychic](new-type-chart)

Then give it to some Pokémon and moves.` },

  { id: "mega", title: "Add a Mega Evolution or another form", minutes: 8, text: `
A form is the same Pokémon with some things changed. Anything you leave empty stays the same as the original. A Mega Evolution is a form with a stone.

Make the stone first:

1. On **Projects**, tap **Game data** and choose **Items**.
2. Tap **Records**, then **+ Add**, and give it a name.
3. Under **Flags**, tap **Add a flag…** and choose MegaStone.
4. Tap **Save**.

![The stone, with its flag](mega-stone)

Then the Mega Evolution:

1. Choose **Pokémon** from the list at the top, then **Records**, and pick who it's for.
2. Tap **Forms**, then **+ Mega Evolution**. It starts as a copy, so you only have to change what's different.
3. Change its types, ability and stats. Official ones get 100 more points in total, and HP stays the same.
4. Choose your stone under **Mega Stone** and tap **Save**.
5. Open **Its pictures** and add the front. The rest can be made from it.

![A new Mega Evolution for Bulbasaur](mega-form)

The player needs a Mega Ring in the bag before any of this works, and the Pokémon has to be holding its stone.

For a regional form or something similar, use **+ Add Form**. Then give it out with its number, which is in front of its name in the list. In **Encounters**, form 1 of Rattata is \`RATTATA_1\`.` },
];

const REST: readonly Page[] = [
  { id: "draw", title: "Draw or fix a sprite on your phone", minutes: 6, text: `
1. Tap **Sprites** at the bottom.
2. Choose a folder and then the picture, or tap **New** to start from nothing.
3. One finger draws. Two fingers move and zoom the picture.
4. If you keep marking it while you're trying to move around, tap the hand next to **Fit**. One finger moves the picture until you tap it again.
5. Tap **Pick** and then the drawing to use a colour that's already there. Tap the big square for any other colour.
6. Tap the small picture in the corner to see it in a battle or walking around.
7. Tap **Save**.

![All sixteen steps of a walking sprite](draw-drawing)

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

![A head and a body from two different characters](make-character-maker)

It uses the sprites that are already in your game. That means the credits for those sprites still apply, so keep them in your credits list.

It works best with sprites in the same style. Long hair and big hats can leave a stray pixel or two, which is why it opens in the editor before it's saved.` },

  { id: "fonts", title: "Use your own font", minutes: 3, text: `
1. On **Projects**, tap **Art and sound**, then **Fonts**.
2. Tap **Add** and choose a TTF or OTF file.
3. Go to **Database** and choose **System**.
4. Under **Font**, choose it for **Messages and menus**. This one saves straight away.

![The font is in the game](fonts-added)

![Now the game uses it](fonts-chosen)

Use **Play the game** to have a proper look at it. A font made for books will be too thin or too small, so go for something chunky that was made for games. Check that it has an é as well, or every Pokémon and Poké Ball will have a hole in it.

If the text sits too high or too low, that's a number in the scripts. Search **Scripts** for FONT_Y_OFFSET.

Fonts have licences. Plenty of free ones don't let you hand them out with a game, so read it before you share yours.` },

  { id: "fix-text", title: "Fix typos, or translate your game", minutes: 5, text: `
**Game text** puts everything the player reads in one place, so you don't have to open events one at a time to find a spelling mistake.

To fix something:

1. On **Projects**, tap **Game text** and search for it.
2. Tap the line, change it, and tap **Save**.
3. To change a word everywhere, tap **Replace**. It shows you what it'll change first.

![Changing a word everywhere at once](fix-text-replace)

To translate it:

1. Tap **Translate**, choose what you want to take out, then **Save a file**.
2. Open it in a spreadsheet and put the translation in its own column. Leave the others alone, because that's how it knows where each line goes.
3. Save it as CSV, then bring it back in from the same screen.
4. Tap **Look them over**, then save.

Make a save point first if you're translating the whole game.` },

  { id: "add-plugin", title: "Add a plugin, like following Pokémon", minutes: 5, text: `
Following Pokémon, a new Pokédex, a different battle screen. Somebody has probably made it already, and most of them are on Eevee Expo or the Essentials forums.

1. Check that it's for your version of Essentials. This matters more than anything else here.
2. Download it as a ZIP. Don't unpack it.
3. On **Projects**, tap **Plugins**, then **Install a ZIP**, and choose it.
4. Read what it says. It lists what it's going to change, and whether it needs another plugin first.
5. Tap **Install**.

![What it shows you before anything happens](add-plugin-look)

![Installed](add-plugin-installed)

Now run the game once before you do anything else. The game sets up new plugins the next time it starts, so that's when you'll find out if there's a problem.

If something does go wrong, open the plugin in the list and tap **Turn off**. There's also a save point from just before you installed it.

Some plugins need more than installing. Following Pokémon needs a walking sprite for each Pokémon, for example, so read the page you got it from. And put whoever made it in your credits.` },
];

export const GUIDES: readonly { title: string; pages: readonly Page[] }[] = [
  { title: "Getting started", pages: START },
  { title: "Maps", pages: MAPS },
  { title: "People and story", pages: PEOPLE },
  { title: "Pokémon and battles", pages: BATTLES },
  { title: "Art, text and plugins", pages: REST },
];
