# Essentials Studio Mobile manual

This is the same manual that's in the app under Help, where it works offline. It's written for the phone layout.

**Getting started**

- [Import a game and make your first change](#first-changes)
- [Make the project your own](#make-it-yours)
- [Play your game on your phone](#play)
- [Go back after you've broken something](#undo-mess)

**Maps**

- [Paint a map, and save a house as a stamp](#paint-map)
- [Build a new route from nothing](#new-route)
- [Add a tileset and set what blocks the player](#tileset)
- [Make a door that goes both ways](#door)
- [Join two routes together](#connect)
- [Give a map music](#music)
- [Put places on the town map, and let the player fly](#town-map)
- [Dark caves, rain and other map settings](#map-feel)

**People and story**

- [Add a person who gives an item](#person)
- [Make dialogue look right](#talking)
- [Make people say something different later](#switches)
- [Block the road until something happens](#guard)
- [Make a scene where someone walks up to you](#cutscene)
- [Make a Pokémon Center and a shop](#town-services)
- [Let the player choose a starter](#starter)
- [Legendaries, gifts and trades](#special-pokemon)
- [Trees to cut, rocks to smash and boulders to push](#obstacles)

**Pokémon and battles**

- [Add your own Pokémon](#new-pokemon)
- [Choose which wild Pokémon live on a map](#wild)
- [Make a new trainer and put them on a route](#trainer)
- [Make a gym leader who gives a badge](#gym-leader)
- [Make a new move, and a TM for it](#make-move)
- [Make a new item](#make-item)
- [Make a new ability](#ability)
- [Add a new type](#new-type)
- [Add a Mega Evolution or another form](#mega)

**Art, text and plugins**

- [Draw or fix a sprite on your phone](#draw)
- [Make a new NPC without drawing one](#make-character)
- [Fix typos, or translate your game](#fix-text)
- [Add a plugin, like following Pokémon](#add-plugin)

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
- [Where to learn more](#more)

# Getting started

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

<img src="../src/manual/shots/first-changes-home.webp" alt="Maps is at the bottom" width="300">

*Maps is at the bottom. Taken in v0.7.0.*

<img src="../src/manual/shots/first-changes-painted.webp" alt="One path tile painted, and the Save button" width="300">

*One path tile painted, and the Save button. Taken in v0.7.0.*

Your original ZIP never gets touched, so if you don't like what you did, you can import it again and start over.

If you only remember one thing, it's that Save keeps your work in the app and Export ZIP gets it out. You need both.

<a id="make-it-yours"></a>

## Make the project your own

A fresh copy of Essentials is a demo with somebody else's name on it. These are the things to change before you build anything.

1. On **Projects**, tap **Database** and choose **System** from the list at the top.
2. Tap **Rename the game…** and type your title. Do this one early, because the game keeps its save files under that name.
3. Under **Where the game starts**, tap **Choose on the map…**. Pick the map, tap the tile, then tap **Use**.
4. Tap **Save**.

<img src="../src/manual/shots/make-it-yours-system.webp" alt="The System screen, with the button for changing the name of the game" width="300">

*The System screen, with the button for changing the name of the game. Taken in v0.7.0.*

<img src="../src/manual/shots/make-it-yours-start.webp" alt="Choosing the tile the player starts on" width="300">

*Choosing the tile the player starts on. Taken in v0.7.0.*

The rest is in **Game data**, under **Settings**:

- **Start Money** is what the player begins with.
- The player characters are there too, with the pictures they walk, run and surf with.
- **Where the player wakes up after losing** is not the start of the game. It's where they end up if they lose before they've healed at a Pokémon Center.

The demo maps can go whenever you like, but don't delete one until nothing leads to it. Tap **Check** after you've deleted a few and it'll list any door that goes nowhere.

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

<img src="../src/manual/shots/play-place.webp" alt="Starting from a place you choose" width="300">

*Starting from a place you choose. Taken in v0.7.0.*

It always runs a copy, so nothing you do in there changes your project.

In the web app, you get the copy as a ZIP. Unpack it on your computer and run it there. JoiPlay hasn't been tested on many phones yet, so if it doesn't work on yours, please report it from **Settings**.

<a id="undo-mess"></a>

## Go back after you've broken something

It happens. Save points are for when **Undo** isn't enough.

1. Before you try something big, tap **Save points** on **Projects**.
2. Give it a name you'll recognise and tap **Make one**.
3. If it goes wrong, open **Save points** again and tap the one you want. It lists what would change.
4. Tap **Go back to this**.

<img src="../src/manual/shots/undo-mess-back.webp" alt="The save point, and what's changed since" width="300">

*The save point, and what's changed since. Taken in v0.7.0.*

The app also makes one by itself when you open a project that has changed since last time.

Save points don't include pictures or sounds, because those would take up a heap of room. They're also kept inside the app, so they don't replace a proper backup. Export a ZIP now and then and put it somewhere else.

# Maps

<a id="paint-map"></a>

## Paint a map, and save a house as a stamp

Painting one tile at a time is fine for paths. For trees and houses it gets old pretty quickly, so that's what stamps are for.

1. Open the map and tap **Edit map**.
2. Choose a layer along the top. Ground goes on 1, and things that sit on the ground go on 2 or 3.
3. Tap **Tiles** and pick a tile. Drag across a few if you want to paint them together.
4. Paint with one finger. Use two fingers to move the map or zoom in.
5. To cover a big area, use **Fill**, or **Rect** for a box. **Rect** is under **More**.

<img src="../src/manual/shots/paint-map-more.webp" alt="Select is under More" width="300">

*Select is under More. Taken in v0.7.0.*

Now for the stamp:

1. Tap **More**, then **Select**, and drag a box around a house that's already on your map.
2. Tap **Stamp**, give it a name, then **Save stamp**.
3. Tap the map wherever you want another one. The bottom of the stamp goes on the tile you tap.

<img src="../src/manual/shots/paint-map-select.webp" alt="The house picked out, ready to keep as a stamp" width="300">

*The house picked out, ready to keep as a stamp. Taken in v0.7.0.*

A stamp takes every layer with it, so the roof still goes over the player. They're also under **Stamps** later on, along with pieces the app found repeated on your maps.

**Undo** goes back as many steps as you need, so don't be too careful.

<a id="new-route"></a>

## Build a new route from nothing

Do the ground first, then the edges, then the grass. If you start with the details you'll only end up painting over them.

1. On **Projects**, tap **New map**. Give it a name and a size, and choose the tileset it uses.
2. Tap **Create**. The new map opens by itself. Tap **Edit map**.
3. On layer 1, pick your grass from **Tiles**, tap **Fill**, then tap the map.
4. Pick a path tile, then tap **More** and **Rect**, and drag out the path.
5. Do the same with your tall grass.
6. Go to layer 2 and put trees down both sides. Trees go on layer 2 so the ground still shows around them.
7. Tap **Save**.

<img src="../src/manual/shots/new-route-create.webp" alt="Giving the new map a name, size and tileset" width="300">

*Giving the new map a name, size and tileset. Taken in v0.7.0.*

<img src="../src/manual/shots/new-route-painted.webp" alt="Trees on layer 2, with the ground underneath faded out" width="300">

*Trees on layer 2, with the ground underneath faded out. Taken in v0.7.0.*

The player can walk off any edge you leave open, and if there's no map there they'll just stop. So either block it or [join another map to it](#connect).

The route still needs a few things before it's a route:

- Its wild Pokémon, which is [its own guide](#wild).
- An entry in **Game data** under **World**. Use **+ Add Map** there, then tick **Outdoors** and **Show area name on entry**.
- Some music. [That's here](#music).

<a id="tileset"></a>

## Add a tileset and set what blocks the player

A tileset is a picture, plus a list of what each tile in it does. The second half is the part that gets forgotten, and it's why people can walk through your brand new trees.

The picture has to be 256 pixels wide. That's eight tiles of 32 by 32. It can be as tall as you need.

1. On **Projects**, tap **Art and sound**, then **Tilesets**, then **Add**, and choose the picture.
2. Go to **Database** and choose **Tilesets**.
3. Tap **+ New**, give it a name, then choose your picture next to **Tileset**.
4. With **Passage** chosen, tap every tile the player shouldn't be able to walk on. O means they can and X means they can't.
5. Tap **Save**.

<img src="../src/manual/shots/tileset-added.webp" alt="The new picture in the Tilesets folder" width="300">

*The new picture in the Tilesets folder. Taken in v0.7.0.*

<img src="../src/manual/shots/tileset-passage.webp" alt="Water, a rock and a tree set so they can't be walked on" width="300">

*Water, a rock and a tree set so they can't be walked on. Taken in v0.7.0.*

The other buttons are worth knowing:

- **Priority** puts a tile over the player's head. Treetops and roofs need at least 1, and it goes up the further the tile is from the ground.
- **Terrain Tag** tells the game what the ground is. Tap a tile until it has the number you want. 2 is tall grass and 7 is water.
- **Bush Flag** hides the player's feet, so it goes with tall grass.
- **Counter Flag** lets the player talk across it, like a shop counter.

Now it's in the list when you make a new map. For one you already have, press and hold it on **Projects** and open **Properties...**. Be careful with that though, because every tile on the map will turn into whatever is in the same spot in the new picture.

<a id="door"></a>

## Make a door that goes both ways

A door is really two events, one on each map. Forgetting the second one is how you end up stuck inside a house, so the app can make both.

1. Open the map with the building on it, tap **Edit map** and choose the **Events** layer.
2. Tap **New event**, then tap the door.
3. Choose **Door**.
4. Next to **Leads to**, tap **Choose a place**. Pick the inside map and tap the tile the player should arrive on.
5. Leave **Make the way back too** on. It works out where the exit should go, and you can move it if it guessed wrong.
6. Tap **Make and try it** and walk in and out.

<img src="../src/manual/shots/door-where.webp" alt="Picking the tile inside the house" width="300">

*Picking the tile inside the house. Taken in v0.7.0.*

<img src="../src/manual/shots/door-form.webp" alt="The door, and the way back it worked out" width="300">

*The door, and the way back it worked out. Taken in v0.7.0.*

For stairs, caves and doormats, use **Stairs or exit** instead. It's the same form without the door opening.

<a id="connect"></a>

## Join two routes together

If you've ever worked out connection offsets by hand, you'll know why this is here. You put the maps next to each other and it works out the numbers.

1. On **Projects**, tap **World**.
2. Tap **Add a map** if one of them isn't there yet.
3. Tap a map, then **Move**, and drag it until its edge touches the other one.
4. Use the arrows to move it one tile at a time until the paths line up.
5. Tap **Put here**. That saves it.
6. Tap a map and then **Walk here** to make sure you can cross.

<img src="../src/manual/shots/connect-move.webp" alt="Lining up River Trail with the town" width="300">

*Lining up River Trail with the town. Taken in v0.7.0.*

If the player stops at the edge, it's nearly always a tile on the other side that can't be walked on.

<a id="music"></a>

## Give a map music

First get the song into the game, if it isn't there already:

1. On **Projects**, tap **Art and sound**, then **Music**, then **Add**. OGG is the best choice because it loops cleanly.

Then put it on the map:

1. On **Projects**, tap the three dots next to the map and choose **Properties...**.
2. Turn on **Auto-Play BGM**, then tap **File**.
3. Tap the play button next to a song to hear it. Tap its name to use it.
4. Tap **OK**.

<img src="../src/manual/shots/music-choose.webp" alt="Picking a song. The blue button plays it" width="300">

*Picking a song. The blue button plays it. Taken in v0.7.0.*

<img src="../src/manual/shots/music-map.webp" alt="The song chosen for Route 1" width="300">

*The song chosen for Route 1. Taken in v0.7.0.*

If you go between two maps with the same song, it keeps playing and doesn't start over. That's why a town and the houses in it usually share one.

Battle music works differently. What the whole game uses is in **Game data** under **Settings**. If you want one route to have its own, choose the map under **World** and set **Wild battle music** or **Trainer battle music** there.

<a id="town-map"></a>

## Put places on the town map, and let the player fly

There are two sides to this. The town map needs to know where a place is, and the place needs to know where it is on the town map.

1. On **Projects**, tap **Game data** and choose **Town map**.
2. Tap a square, then **Name this square**, and type the name.
3. If it covers a few squares, tap **Same name on more squares** and drag over them.
4. For a town, tap the box under **Fly takes you to**. Choose the map and tap the tile outside the Pokémon Center.
5. Tap **Save**.

<img src="../src/manual/shots/town-map-square.webp" alt="A new square with a name" width="300">

*A new square with a name. Taken in v0.7.0.*

<img src="../src/manual/shots/town-map-fly.webp" alt="Choosing where Fly lands" width="300">

*Choosing where Fly lands. Taken in v0.7.0.*

Now the other half:

1. Choose **World** from the list at the top.
2. Tap **Records** and choose the map.
3. Tap **Region Map**, then tap the square you just named.
4. Tap **Save**.

<img src="../src/manual/shots/town-map-where.webp" alt="Telling the game where the map is" width="300">

*Telling the game where the map is. Taken in v0.7.0.*

Without that, the player has no marker when they open the town map there. Remember to do it for caves and houses as well, or the marker will vanish when they walk inside.

The player can only fly somewhere they've already been. They also need a Pokémon that knows Fly, whichever badge your game asks for, and to be standing outdoors.

<a id="map-feel"></a>

## Dark caves, rain and other map settings

None of this is on the map itself. It's in the game data, and each map has its own page.

1. On **Projects**, tap **Game data** and choose **World** from the list at the top.
2. Tap **Records** and choose the map. If it isn't there, pick it at the bottom and tap **+ Add Map**.

For a dark cave:

1. Tick **Dark (needs Flash)**.
2. Set **Environment** to Cave. That changes the battles, including which moves and balls do something different there.

<img src="../src/manual/shots/map-feel-cave.webp" alt="A cave that needs Flash" width="300">

*A cave that needs Flash. Taken in v0.7.0.*

For rain:

1. Choose it under **Weather**.
2. Set **Weather chance (%)**. The game rolls for it when the player walks in, so 100 means it always rains.

<img src="../src/manual/shots/map-feel-weather.webp" alt="Rain on River Trail, every time" width="300">

*Rain on River Trail, every time. Taken in v0.7.0.*

Tick **Outdoors** for anything under the sky. It's what makes the day and night colours work, and the player can't use Fly without it. Don't tick it for a cave or a house.

# People and story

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

<img src="../src/manual/shots/person-new.webp" alt="New event is at the bottom once you're on the Events layer" width="300">

*New event is at the bottom once you're on the Events layer. Taken in v0.7.0.*

<img src="../src/manual/shots/person-form.webp" alt="A person who gives you a Potion, once" width="300">

*A person who gives you a Potion, once. Taken in v0.7.0.*

What you get is a normal event. Tap it on the **Events** layer and you'll see the commands, and you can change any of them.

<a id="talking"></a>

## Make dialogue look right

A message box fits two lines. If someone has more to say than that, give them more boxes, not a longer one.

1. Open the map, tap **Edit map**, choose the **Events** layer and tap the person.
2. Tap the pencil next to **Show Text**.
3. Write what they say. The buttons underneath put things in for you, like the player's name or a pause.
4. To colour a word, tap **Red** or **Blue**, write it, then tap **Normal colour**. If you leave that last one out, the rest of the message stays coloured.
5. Tap **OK**, then **Save & close**.

<img src="../src/manual/shots/talking-text.webp" alt="A message with the player's name and a red word in it" width="300">

*A message with the player's name and a red word in it. Taken in v0.7.0.*

To ask the player something, tap **+ Insert**, then **Recipes**, and choose **Yes or no question**. You write the question and both answers, and it makes the branches for you. For more than two answers, use **Show Choices** under **Commands**.

The codes only turn into something in the game or in a walk test. So \PN is meant to look like that while you're editing.

<a id="switches"></a>

## Make people say something different later

An event can have more than one page, and the game uses the last page whose conditions are met. So you put what they say now on page 1, and what they say later on page 2 with a switch on it.

1. Make a person who says the first thing. [There's a guide for that](#person).
2. Tap them on the **Events** layer, then tap the three dots and **Duplicate**. Now you have a page 2 with the same person on it.
3. Tap **Properties**, turn on **Switch 1**, and choose the switch.
4. Go back to **Commands** and change what they say.
5. Tap **Save & close**.

<img src="../src/manual/shots/switches-pages.webp" alt="The page buttons. Duplicate copies the page you're on" width="300">

*The page buttons. Duplicate copies the page you're on. Taken in v0.7.0.*

<img src="../src/manual/shots/switches-switch.webp" alt="Page 2 only runs once the switch is on" width="300">

*Page 2 only runs once the switch is on. Taken in v0.7.0.*

Something has to turn that switch on, and that can be anywhere in the game. Add **Control Switches** to an event and choose the same one. A gym leader can also do it when they lose.

If it's only about this one person, like something they say the first time and never again, you don't need a switch. Use **First time only** under **Recipes**.

Give your switches proper names. You will not remember what number 64 was for.

<a id="guard"></a>

## Block the road until something happens

This is the guard who won't let you out of town until you've done something. He's really just standing in a gap, and a switch gets rid of him.

1. Open the map, tap **Edit map** and choose the **Events** layer.
2. Tap **New event**, then tap a tile in a gap the player can't walk around.
3. Choose **Blocks the way** and write what he says.
4. Leave it on **Once a switch is on**, tap **+ New switch** and name it after what the player has to do.
5. Tap **Make it**.

<img src="../src/manual/shots/guard-form.webp" alt="A guard who waits for the player to meet the Professor" width="300">

*A guard who waits for the player to meet the Professor. Taken in v0.7.0.*

Now something needs to turn it on:

1. Tap the person who matters, and tap **+ Add command** at the end of their commands.
2. Choose **Control Switches**, then tap the switch and choose yours.
3. Tap **Done**, then **Save & close**.

<img src="../src/manual/shots/guard-on.webp" alt="Turning the switch on after talking to someone" width="300">

*Turning the switch on after talking to someone. Taken in v0.7.0.*

If you only care about badges, choose **With enough badges** and set how many. You don't need a switch for that. The player talks to him, and he leaves if they have enough.

Use **Make and try it**, then try to walk around him. It's nearly always one tile you forgot.

<a id="cutscene"></a>

## Make a scene where someone walks up to you

The scene isn't on the person. It's on the tile the player steps on, and it tells the person what to do. That's the trick to nearly every cutscene.

1. Put the person on the map first.
2. Tap **New event**, tap a tile the player has to cross in a straight line from them, and choose **Blank event**.
3. Tap **Properties**, scroll down to **Trigger**, and choose Player Touch.
4. Go back to **Commands**, tap **+ Insert**, then **Recipes**, then **Walk up to the player**.
5. Tap **Someone else** and choose the person. Write what they say, then tap **Add to event**.
6. Tap **+ Add command** and choose **Control Self Switch**. Leave it on A and ON, then tap **Done**.

<img src="../src/manual/shots/cutscene-trigger.webp" alt="The scene starts when the player steps on the tile" width="300">

*The scene starts when the player steps on the tile. Taken in v0.7.0.*

<img src="../src/manual/shots/cutscene-notice.webp" alt="The villager walks over and talks" width="300">

*The villager walks over and talks. Taken in v0.7.0.*

It would run every time they step there, so it needs an empty page to stop it:

1. Tap the three dots, then **+ Page**.
2. Under **Properties**, turn on **Self Switch**. Leave it on A.
3. Don't add any commands. Tap **Save & close**.

<img src="../src/manual/shots/cutscene-empty.webp" alt="An empty second page, so it only happens once" width="300">

*An empty second page, so it only happens once. Taken in v0.7.0.*

To send them back where they came from, add **Walk somewhere** before the self switch. **Surprise** and **Pokémon cry** are in the same list.

If the path is two tiles wide, you need the scene on both of them, or the player can walk right past it. Use the same switch for both, not a self switch, or it'll happen twice.

<a id="town-services"></a>

## Make a Pokémon Center and a shop

Both are inside maps with a couple of people in them. Make the map first, then [put a door on it](#door).

1. Open the inside map, tap **Edit map** and choose the **Events** layer.
2. Tap **New event**, tap the tile behind the counter, and choose **Nurse**.
3. Tap **Make it**. She offers to heal, and the player comes back here if they lose a battle.
4. Do the same with **Storage PC**, on the tile with the computer.
5. For the shop, choose **Shop** and use **+ Add an item** for everything it sells.

<img src="../src/manual/shots/town-services-nurse.webp" alt="The nurse" width="300">

*The nurse. Taken in v0.7.0.*

<img src="../src/manual/shots/town-services-shop.webp" alt="A shop that sells two things" width="300">

*A shop that sells two things. Taken in v0.7.0.*

If there's a counter between her and the player, its tile needs the **Counter Flag**, or they can't talk to her over it. That's in **Database**, under **Tilesets**.

There's one more thing, and it's for the move Teleport. In **Game data** under **World**, choose the map inside the Pokémon Center and find **Where Teleport takes you**. Choose the tile outside, in front of the door.

Prices aren't set in the shop. They belong to the item, so if you change what a Potion costs, it changes in every shop.

<a id="starter"></a>

## Let the player choose a starter

Three balls on a table, and you only get one. What makes that work is one switch that all three share.

1. Open the map, tap **Edit map** and choose the **Events** layer.
2. Tap **New event**, tap the tile for the first ball, and choose **Starter Pokémon**.
3. Choose the Pokémon and its level.
4. Under **Switch they all share**, tap **+ New switch**. The name it suggests is fine.
5. Tap **Make it**.
6. Do the second and third ones the same way, but choose the switch you already made.

<img src="../src/manual/shots/starter-switch.webp" alt="Making the switch for the first one" width="300">

*Making the switch for the first one. Taken in v0.7.0.*

<img src="../src/manual/shots/starter-form.webp" alt="The first starter, ready to go" width="300">

*The first starter, ready to go. Taken in v0.7.0.*

When the player takes one, its ball disappears and the other two say to leave them alone.

You can use that switch for everything that comes next. Put it on a guard so nobody leaves town without a Pokémon, or on page 2 of the Professor so he stops asking them to choose.

<a id="special-pokemon"></a>

## Legendaries, gifts and trades

These all start the same way. Open the map, tap **Edit map**, choose the **Events** layer, tap **New event** and then the tile.

For a legendary standing in a cave:

1. Choose **Wild Pokémon**.
2. Choose the Pokémon and its level, and give it a picture so the player can see it.
3. Tap **Make it**. It disappears after the battle, whether they catch it or knock it out.

<img src="../src/manual/shots/special-pokemon-wild.webp" alt="A level 50 Mewtwo waiting in a cave" width="300">

*A level 50 Mewtwo waiting in a cave. Taken in v0.7.0.*

For someone who gives you one, choose **Gift Pokémon**. They ask first, and they only count it as given once the player has actually got it.

For a trade:

1. Make the person, then open them and delete what they say.
2. Tap **+ Insert**, then **Recipes**, then **Trade Pokémon**.
3. Choose what they want and what they give. Fill in the nickname and the trader's name, because both of those stay on the Pokémon.
4. Tap **Add to event**, then **Save & close**.

<img src="../src/manual/shots/special-pokemon-trade.webp" alt="Swapping a Pidgey for an Eevee" width="300">

*Swapping a Pidgey for an Eevee. Taken in v0.7.0.*

If you don't want the player to run from your legendary, or to black out if they lose, use the **Wild battle** recipe instead. It has boxes for both.

<a id="obstacles"></a>

## Trees to cut, rocks to smash and boulders to push

Essentials already knows how these work. The event only needs the right name and the right command, and the forms do both.

1. Open the map, tap **Edit map** and choose the **Events** layer.
2. Tap **New event**, then tap the tile.
3. Choose **Small tree** for Cut, **Cracked rock** for Rock Smash, or **Boulder** for Strength.
4. Tap **Make it**.

<img src="../src/manual/shots/obstacles-map.webp" alt="A boulder, a small tree, a cracked rock and a berry patch on Route 1" width="300">

*A boulder, a small tree, a cracked rock and a berry patch on Route 1. Taken in v0.7.0.*

Trees and rocks come back when the player leaves and returns. So don't use one to block something the player only needs to get past once. Use [a guard](#guard) for that.

A boulder needs somewhere to go. Leave enough room behind it, and make sure the player can't push it into a spot where they'd be stuck.

**Berry patch** is in the same list. It starts empty, and the player plants whatever they like in it.

By default the player needs the right badge before they can use these moves outside of battle. Which badge goes with which move is in the game's settings script.

# Pokémon and battles

<a id="new-pokemon"></a>

## Add your own Pokémon

All you need to start is one picture of the front. The rest gets made from it, so the Pokémon works in the game straight away and you can replace things as you draw them.

1. On **Projects**, tap **Game data**. It opens on Pokémon.
2. Tap **Records**, then **+ New Pokémon**.
3. Give it a name and choose its front picture. If the background is a plain colour, it gets taken away.
4. Choose its type. **Start from** copies the stats, moves and abilities of a Pokémon that's already there, which beats filling in every box yourself.
5. If it evolves from something, turn that on and choose how.
6. Tap **Add to the game**.

<img src="../src/manual/shots/new-pokemon-new.webp" alt="One picture chosen, and the rest made from it" width="300">

*One picture chosen, and the rest made from it. Taken in v0.7.0.*

The back, shinies and icon it makes are only there to get you going. The back is the front flipped around, so draw a real one when you can. They're on the **Pictures** tab, and **Draw** opens them in the sprite workshop.

Now it needs somewhere to live, so have a look at the wild Pokémon guide.

<a id="wild"></a>

## Choose which wild Pokémon live on a map

1. On **Projects**, tap **Game data** and choose **Encounters** from the list at the top.
2. Tap **Records** and choose the map. If it isn't there, use **+ Add Map**.
3. Use **+ Add encounter type…** for each way of finding them, like Land for grass, Water for surfing, or Old Rod.
4. Tap **+ Add Pokémon**, choose it, then set how common it is and its lowest and highest level.

<img src="../src/manual/shots/wild-list.webp" alt="Eevee added as the rare one on Route 1" width="300">

*Eevee added as the rare one on Route 1. Taken in v0.7.0.*

The first number is its share, not a percentage. If you have one at 20 and one at 10, the first turns up twice as often. The app works out the actual percentage and shows it next to the number, so you don't have to make them add up to 100.

Encounters also need the right ground. If nothing shows up in your grass, the tile probably doesn't have a grass terrain tag. You can set that in **Database**, under **Tilesets**.

To check it, start a walk test, open its options and make sure **Wild Pokémon** is on. It'll tell you what you would have run into.

<a id="trainer"></a>

## Make a new trainer and put them on a route

There are two halves to this. The trainer and their team live in the game data, and the event on the map just points to them.

First, the trainer:

1. On **Projects**, tap **Game data**, then choose **Trainers** from the list at the top.
2. Tap **Records**, then **+ New trainer**.
3. Give them a name. Use **Existing kind** for something like a Camper that's already in your game, or **New kind** to make your own and choose its pictures.
4. Tap **Add Pokémon** and build the team. You'll see what each one knows at that level, and what the whole team is weak to.
5. Write what they say when they lose, then tap **Add to the game**.

<img src="../src/manual/shots/trainer-team.webp" alt="A new trainer with one Pokémon" width="300">

*A new trainer with one Pokémon. Taken in v0.7.0.*

Then put them on the map:

1. Open the map, tap **Edit map** and choose the **Events** layer.
2. Tap **New event**, tap the tile, and choose **Trainer**.
3. Choose the trainer you just made.
4. Choose how far away they can spot the player, and what they say before and after.
5. Tap **Make and try it**. The walk test doesn't do battles, but it'll show you whether they notice you.

<img src="../src/manual/shots/trainer-event.webp" alt="Putting her on the map" width="300">

*Putting her on the map. Taken in v0.7.0.*

<a id="gym-leader"></a>

## Make a gym leader who gives a badge

A gym leader is a trainer who does a few more things when they lose. The form covers all of them.

1. Make the trainer and their team first. [That's in this guide](#trainer). You can also use one that's already there.
2. On the gym's map, tap **New event** on the **Events** layer, tap the tile, and choose **Gym leader**.
3. Choose the trainer, then write what they say before and after the battle.
4. Name the badge, and set its number. The number is its place on the trainer card, so the first gym is 1.
5. If they give a TM as well, choose it under **Gives as well**.
6. Under **Switch to turn on**, make a switch if anything else in the game is waiting for this battle.
7. Tap **Make it**.

<img src="../src/manual/shots/gym-leader-form.webp" alt="The leader, what they say, and the badge" width="300">

*The leader, what they say, and the badge. Taken in v0.7.0.*

<img src="../src/manual/shots/gym-leader-switch.webp" alt="The TM, and the switch that other events can wait for" width="300">

*The TM, and the switch that other events can wait for. Taken in v0.7.0.*

The badges have pictures in the game's own files, and they're in the same order as the numbers. Look for the trainer card pictures in **Art and sound** when you're ready to draw your own.

To check the battle itself you need **Play the game**. In a walk test you just choose whether you won.

<a id="make-move"></a>

## Make a new move, and a TM for it

What a move does comes from its function code, and that points to a piece of script. You don't have to write one. You can borrow it from a move that already does what you want.

1. On **Projects**, tap **Game data** and choose **Moves**.
2. Tap **Records**, then **+ Add**.
3. Give it a name. The internal ID fills itself in.
4. Set the type, category, power and accuracy.
5. Tap **Same effect as another move…** and choose one. It copies the effect, its chance and who it can hit. If it should only do damage, skip this.
6. If the user touches the target, tap **Add a flag…** and choose Contact.
7. Write a description and tap **Save**.

<img src="../src/manual/shots/make-move-new.webp" alt="A new move with its type and power" width="300">

*A new move with its type and power. Taken in v0.7.0.*

<img src="../src/manual/shots/make-move-effect.webp" alt="After copying the effect of Mud Shot, which always lowers Speed" width="300">

*After copying the effect of Mud Shot, which always lowers Speed. Taken in v0.7.0.*

Now the TM:

1. Choose **Items** from the list at the top, tap **Records**, then **+ Add**.
2. Name it. Essentials goes up to TM100 already, so start at TM101.
3. Set **Pocket** to TMs & HMs and **Field Use** to TM.
4. Choose your move under **Move (TM/HM/TR)** and tap **Save**.

<img src="../src/manual/shots/make-move-tm.webp" alt="A TM for the new move" width="300">

*A TM for the new move. Taken in v0.7.0.*

Nobody can learn it yet. Open each Pokémon that should, and add the move to **Tutor Moves** on the **Base** tab. That list is for TMs as well, even though the name doesn't say so. If they should learn it by levelling up, that's on the **Moves** tab.

It also needs an animation, or the game will use a plain one for its type.

<a id="make-item"></a>

## Make a new item

There are two kinds of items. Some are only there so the game can check whether you have them, and you can make those without any code. Others do something when you use them, and that takes a script.

Say you want a letter to deliver:

1. On **Projects**, tap **Game data** and choose **Items**.
2. Tap **Records**, then **+ Add**.
3. Give it a name and a description.
4. Set **Pocket** to Key Items.
5. Under **Flags**, tap **Add a flag…** and choose KeyItem, so it can't be sold or thrown away.
6. Tap **Save**.

<img src="../src/manual/shots/make-item-new.webp" alt="A key item" width="300">

*A key item. Taken in v0.7.0.*

Then somebody has to want it:

1. Open the person it's for, tap **+ Insert**, then **Recipes**, then **Wants an item**.
2. Choose the item, and write what they say with it and without it.
3. Tap **Add to event**, then **Save & close**.

<img src="../src/manual/shots/make-item-wants.webp" alt="Someone who takes the letter if you have it" width="300">

*Someone who takes the letter if you have it. Taken in v0.7.0.*

Its picture goes in **Art and sound**, under **Item icons**. It's 48 by 48, and its name is the item's ID.

If you want it to work like something that already exists, such as a better Potion, have a look at what the [ability guide](#ability) does with the script. It's the same idea.

<a id="ability"></a>

## Make a new ability

I'll be honest, this is one of the few things you can't do without touching a script. You can usually get away with one line though, by copying an ability that's already there.

First, the part everyone sees:

1. On **Projects**, tap **Game data** and choose **Abilities**.
2. Tap **Records**, then **+ Add**. Give it a name and a description, then tap **Save**.

<img src="../src/manual/shots/ability-new.webp" alt="The name and description" width="300">

*The name and description. Taken in v0.7.0.*

It's in the game now, but it doesn't do anything. So find one that does nearly what you want. Steelworker powers up Steel moves, so it's a good start for one that powers up Water moves:

1. Close that, tap **Scripts**, then tap the magnifying glass.
2. Search for the ID of the ability with a colon in front, like `:STEELWORKER`.
3. Tap the result in Battle_AbilityEffects to read it.

<img src="../src/manual/shots/ability-find.webp" alt="Everywhere the scripts mention Steelworker" width="300">

*Everywhere the scripts mention Steelworker. Taken in v0.7.0.*

Then add yours:

1. Go back to the list of scripts and tap **+**. Call it something like My abilities.
2. Tap it and write your version. This one is from v21.1, and it's one line: `Battle::AbilityEffects::DamageCalcFromUser.add(:SEALEGS, proc { |ability, user, target, move, mults, power, type| mults[:attack_multiplier] *= 1.5 if type == :WATER })`
3. Tap **Save**.

<img src="../src/manual/shots/ability-script.webp" alt="The script for the new ability" width="300">

*The script for the new ability. Taken in v0.7.0.*

If you want exactly the same effect under a new name, it's even shorter: `Battle::AbilityEffects::DamageCalcFromUser.copy(:STEELWORKER, :SEALEGS)`

Keep your own code in your own script. If you change the ones that came with Essentials, you'll have to do it all again when you update.

Some abilities are spread over a few places, so copying one line won't always get you all of it. Test it in a battle before you give it to anyone.

<a id="new-type"></a>

## Add a new type

The chart is the easy part. What people forget is the pictures, so the game shows a blank space where the name should be. The app can draw those for you.

1. On **Projects**, tap **Game data** and choose **Types**.
2. Tap **Records**, then **+ Add Type**, and give it a name.
3. Tap **Make a label…**, choose a colour, then **Add it to the pictures**.
4. Under **Weaknesses**, **Resistances** and **Immunities**, tap the types that go in each.
5. Tap **Save**.

<img src="../src/manual/shots/new-type-new.webp" alt="Choosing a colour for the label" width="300">

*Choosing a colour for the label. Taken in v0.7.0.*

<img src="../src/manual/shots/new-type-made.webp" alt="The finished label, the way the game shows it" width="300">

*The finished label, the way the game shows it. Taken in v0.7.0.*

Those three lists are about attacks coming in. If Dark is under **Weaknesses** for Cosmic, then Dark moves do double damage to Cosmic Pokémon. For Cosmic moves to be strong against something, open that type and add Cosmic to its **Weaknesses**.

If you only do your own type and none of the others, your moves will hit everything for normal damage. So go through the whole chart once. There's a full table at the bottom of the screen.

Then give it to some Pokémon and moves.

<a id="mega"></a>

## Add a Mega Evolution or another form

A form is the same Pokémon with some things changed. Anything you leave empty stays the same as the original. A Mega Evolution is a form with a stone.

Make the stone first:

1. On **Projects**, tap **Game data** and choose **Items**.
2. Tap **Records**, then **+ Add**, and give it a name.
3. Under **Flags**, tap **Add a flag…** and choose MegaStone.
4. Tap **Save**.

<img src="../src/manual/shots/mega-stone.webp" alt="The stone, with its flag" width="300">

*The stone, with its flag. Taken in v0.7.0.*

Then the Mega Evolution:

1. Choose **Pokémon** from the list at the top, then **Records**, and pick who it's for.
2. Tap **Forms**, then **+ Mega Evolution**. It starts as a copy, so you only have to change what's different.
3. Change its types, ability and stats. Official ones get 100 more points in total, and HP stays the same.
4. Choose your stone under **Mega Stone** and tap **Save**.
5. Open **Its pictures** and add the front. The rest can be made from it.

<img src="../src/manual/shots/mega-form.webp" alt="A new Mega Evolution for Bulbasaur" width="300">

*A new Mega Evolution for Bulbasaur. Taken in v0.7.0.*

The player needs a Mega Ring in the bag before any of this works, and the Pokémon has to be holding its stone.

For a regional form or something similar, use **+ Add Form**. Then give it out with its number, which is in front of its name in the list. In **Encounters**, form 1 of Rattata is `RATTATA_1`.

# Art, text and plugins

<a id="draw"></a>

## Draw or fix a sprite on your phone

1. Tap **Sprites** at the bottom.
2. Choose a folder and then the picture, or tap **New** to start from nothing.
3. One finger draws. Two fingers move and zoom the picture.
4. If you keep marking it while you're trying to move around, tap the hand next to **Fit**. One finger moves the picture until you tap it again.
5. Tap **Pick** and then the drawing to use a colour that's already there. Tap the big square for any other colour.
6. Tap the small picture in the corner to see it in a battle or walking around.
7. Tap **Save**.

<img src="../src/manual/shots/draw-drawing.webp" alt="All sixteen steps of a walking sprite" width="300">

*All sixteen steps of a walking sprite. Taken in v0.7.0.*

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

<img src="../src/manual/shots/make-character-maker.webp" alt="A head and a body from two different characters" width="300">

*A head and a body from two different characters. Taken in v0.7.0.*

It uses the sprites that are already in your game. That means the credits for those sprites still apply, so keep them in your credits list.

It works best with sprites in the same style. Long hair and big hats can leave a stray pixel or two, which is why it opens in the editor before it's saved.

<a id="fix-text"></a>

## Fix typos, or translate your game

**Game text** puts everything the player reads in one place, so you don't have to open events one at a time to find a spelling mistake.

To fix something:

1. On **Projects**, tap **Game text** and search for it.
2. Tap the line, change it, and tap **Save**.
3. To change a word everywhere, tap **Replace**. It shows you what it'll change first.

<img src="../src/manual/shots/fix-text-replace.webp" alt="Changing a word everywhere at once" width="300">

*Changing a word everywhere at once. Taken in v0.7.0.*

To translate it:

1. Tap **Translate**, choose what you want to take out, then **Save a file**.
2. Open it in a spreadsheet and put the translation in its own column. Leave the others alone, because that's how it knows where each line goes.
3. Save it as CSV, then bring it back in from the same screen.
4. Tap **Look them over**, then save.

Make a save point first if you're translating the whole game.

<a id="add-plugin"></a>

## Add a plugin, like following Pokémon

Following Pokémon, a new Pokédex, a different battle screen. Somebody has probably made it already, and most of them are on Eevee Expo or the Essentials forums.

1. Check that it's for your version of Essentials. This matters more than anything else here.
2. Download it as a ZIP. Don't unpack it.
3. On **Projects**, tap **Plugins**, then **Install a ZIP**, and choose it.
4. Read what it says. It lists what it's going to change, and whether it needs another plugin first.
5. Tap **Install**.

<img src="../src/manual/shots/add-plugin-look.webp" alt="What it shows you before anything happens" width="300">

*What it shows you before anything happens. Taken in v0.7.0.*

<img src="../src/manual/shots/add-plugin-installed.webp" alt="Installed" width="300">

*Installed. Taken in v0.7.0.*

Now run the game once before you do anything else. The game sets up new plugins the next time it starts, so that's when you'll find out if there's a problem.

If something does go wrong, open the plugin in the list and tap **Turn off**. There's also a save point from just before you installed it.

Some plugins need more than installing. Following Pokémon needs a walking sprite for each Pokémon, for example, so read the page you got it from. And put whoever made it in your credits.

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

Choose the **Events** layer and tap an event to open it. To make one, tap **New event** and then a tile. You'll get a list of the common ones, and each has a short form. There's also **Blank event** if you'd rather build it yourself.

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
- **World**: what each map is like, such as its weather, whether you can ride a bike, and where Teleport goes.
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

<a id="more"></a>

## Where to learn more

This manual is about doing things in this app. Essentials itself goes a lot deeper, and other people have already explained it well.

- The [Essentials wiki](https://essentialsengine.miraheze.org) is the real documentation. Go there when you want to know every setting in a PBS file, or how a script works.
- Thundaga has a long series of video tutorials on YouTube. They're done on a PC, but the ideas are the same, and it's a good way to see a whole game come together.
- [Eevee Expo](https://eeveeexpo.com) has plugins, tilesets, sprites and people who'll answer questions.
- [PokéCommunity](https://www.pokecommunity.com) has older guides and a forum for fan games.

If something you read there says to open a window in RPG Maker XP, it's probably in this app under a similar name. The [list of words](#words) helps with that.
