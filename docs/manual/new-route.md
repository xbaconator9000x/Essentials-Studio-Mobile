[All chapters](../MANUAL.md)

# Build a new route from nothing

About 10 minutes.

Do the ground first, then the edges, then the grass. If you start with the details you'll only end up painting over them.

1. On **Projects**, tap **New map**. Give it a name and a size, and choose the tileset it uses.
2. Tap **Create**. The new map opens by itself. Tap **Edit map**.
3. On layer 1, pick your grass from **Tiles**, tap **Fill**, then tap the map.
4. Pick a path tile, then tap **More** and **Rect**, and drag out the path.
5. Do the same with your tall grass.
6. Go to layer 2 and put trees down both sides. Trees go on layer 2 so the ground still shows around them.
7. Tap **Save**.

<img src="../../src/manual/shots/new-route-create.webp" alt="Giving the new map a name, size and tileset" width="300">

*Giving the new map a name, size and tileset. Taken in v0.7.0.*

<img src="../../src/manual/shots/new-route-painted.webp" alt="Trees on layer 2, with the ground underneath faded out" width="300">

*Trees on layer 2, with the ground underneath faded out. Taken in v0.7.0.*

The player can walk off any edge you leave open, and if there's no map there they'll just stop. So either block it or [join another map to it](connect.md).

The route still needs a few things before it's a route:

- Its wild Pokémon, which is [its own guide](wild.md).
- An entry in **Game data** under **World**. Use **+ Add Map** there, then tick **Outdoors** and **Show area name on entry**.
- Some music. [That's here](music.md).

---

Before this: [Paint a map, and save a house as a stamp](paint-map.md)<br>
Next: [Add a tileset and set what blocks the player](tileset.md)<br>
[All chapters](../MANUAL.md)
