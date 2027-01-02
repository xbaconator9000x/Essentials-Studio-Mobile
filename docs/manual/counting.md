[All chapters](../MANUAL.md)

# Count things, like finding three berries

About 7 minutes.

A switch can only be on or off. If you need to know how many, you need a number the game remembers. RPG Maker calls those variables.

First, make the things to find:

1. Put an item on the map. Choose **Item** when you make the event, then choose the item.
2. Under **Adds 1 to a count**, tap **+ New count** and give it a name.
3. Tap **Make it**.
4. Do the same for the others, but tap **None** there and choose the count you already made.

<img src="../../src/manual/shots/counting-add.webp" alt="Each berry adds 1 when it's picked up" width="300">

*Each berry adds 1 when it's picked up. Taken in v0.8.0.*

It only counts once it's in the bag. If the bag is full, the berry stays there and the number doesn't change.

Then make someone check it:

1. Make a **Blank event** for them, and choose their picture under **Properties**.
2. Go back to **Commands**, tap **+ Insert**, then **Recipes**, then **Check a count**.
3. Choose your count and set how many is enough.
4. Write what they say with enough and without.
5. Tap **Add to event**, then **Save & close**.

<img src="../../src/manual/shots/counting-check.webp" alt="Three or more is enough" width="300">

*Three or more is enough. Taken in v0.8.0.*

Write `{count}` in either message and the game shows the number so far.

If you want to count something else, like people you've talked to, use **Add to a count** from the same list. Put it somewhere that only runs once, or the player can talk to the same person three times.

---

Before this: [Make a scene where someone walks up to you](cutscene.md)<br>
Next: [Use the same event in lots of places](reuse.md)<br>
[All chapters](../MANUAL.md)
