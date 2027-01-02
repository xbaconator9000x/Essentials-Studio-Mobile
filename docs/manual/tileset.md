[All chapters](../MANUAL.md)

# Add a tileset and set what blocks the player

About 10 minutes.

A tileset is a picture, plus a list of what each tile in it does. The second half is the part that gets forgotten, and it's why people can walk through your brand new trees.

The picture has to be 256 pixels wide. That's eight tiles of 32 by 32. It can be as tall as you need.

1. On **Projects**, tap **Art and sound**, then **Tilesets**, then **Add**, and choose the picture.
2. Go to **Database** and choose **Tilesets**.
3. Tap **+ New**, give it a name, then choose your picture next to **Tileset**.
4. With **Passage** chosen, tap every tile the player shouldn't be able to walk on. O means they can and X means they can't.
5. Tap **Save**.

<img src="../../src/manual/shots/tileset-added.webp" alt="The new picture in the Tilesets folder" width="300">

*The new picture in the Tilesets folder. Taken in v0.8.0.*

<img src="../../src/manual/shots/tileset-passage.webp" alt="Water, a rock and a tree set so they can't be walked on" width="300">

*Water, a rock and a tree set so they can't be walked on. Taken in v0.8.0.*

<img src="../../src/manual/shots/tileset-terrain.webp" alt="Water chosen from the list, then tapped onto the water" width="300">

*Water chosen from the list, then tapped onto the water. Taken in v0.8.0.*

The other buttons are worth knowing:

- **Priority** puts a tile over the player's head. Treetops and roofs need at least 1, and it goes up the further the tile is from the ground.
- **Terrain Tag** tells the game what the ground is. Choose something from the list, like Water, then tap every tile that is one.
- **Bush Flag** hides the player's feet, so it goes with tall grass.
- **Counter Flag** lets the player talk across it, like a shop counter.

Now it's in the list when you make a new map. For one you already have, press and hold it on **Projects** and open **Properties...**. Be careful with that though, because every tile on the map will turn into whatever is in the same spot in the new picture.

---

Before this: [Build a new route from nothing](new-route.md)<br>
Next: [Make a door that goes both ways](door.md)<br>
[All chapters](../MANUAL.md)
