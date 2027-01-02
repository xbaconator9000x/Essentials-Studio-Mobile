[All chapters](../MANUAL.md)

# Count things, like finding three berries

About 7 minutes.

A switch can only be on or off. If you need to know how many, you want a variable, which is a number the game remembers.

First, make something that adds to it:

1. Put an item on the map. Choose **Item** when you make the event.
2. Open it. You'll see **Control Self Switch** inside the part that gives the item.
3. Tap the **+ Add command** just under that one, and choose **Control Variables**.
4. Choose a variable, change **Op** to +=, and set **Value** to 1.
5. Tap **Done**, then **Save & close**. Do the same for the others.

<img src="../../src/manual/shots/counting-add.webp" alt="Each one found adds 1" width="300">

*Each one found adds 1. Taken in v0.7.0.*

It has to go inside that part. If you put it at the end, it would count even when the bag was full.

Then make someone check it:

1. Make a **Blank event** for them, and choose their picture under **Properties**.
2. Add a **Conditional Branch**. Change **Type** to Variable and choose yours.
3. Change == to >= and set the number to 3, then tap **Done**.
4. Tap the **+ Add command** inside it, and add what they say when you've found them all.

<img src="../../src/manual/shots/counting-check.webp" alt="Checking for three or more" width="300">

*Checking for three or more. Taken in v0.7.0.*

Always use >= here. If you use == and the player somehow finds a fourth, it'll never be true again.

You can put the number in a message too. Write `\v[6]` and the game shows what variable 6 is up to.

---

Before this: [Make a scene where someone walks up to you](cutscene.md)<br>
Next: [Use the same event in lots of places](reuse.md)<br>
[All chapters](../MANUAL.md)
