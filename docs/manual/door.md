[All chapters](../MANUAL.md)

# Make a door that goes both ways

About 4 minutes.

A door is really two events, one on each map. Forgetting the second one is how you end up stuck inside a house, so the app can make both.

1. Open the map with the building on it, tap **Edit map** and choose the **Events** layer.
2. Tap **New event**, then tap the door.
3. Choose **Door**.
4. Next to **Leads to**, tap **Choose a place**. Pick the inside map and tap the tile the player should arrive on.
5. Leave **Make the way back too** on. It works out where the exit should go, and you can move it if it guessed wrong.
6. Tap **Make and try it** and walk in and out.

<img src="../../src/manual/shots/door-where.webp" alt="Picking the tile inside the house" width="300">

*Picking the tile inside the house. Taken in v0.8.0.*

<img src="../../src/manual/shots/door-form.webp" alt="The door, and the way back it worked out" width="300">

*The door, and the way back it worked out. Taken in v0.8.0.*

For stairs, caves and doormats, use **Stairs or exit** instead. It's the same form without the door opening.

---

Before this: [Add a tileset and set what blocks the player](tileset.md)<br>
Next: [Join two routes together](connect.md)<br>
[All chapters](../MANUAL.md)
