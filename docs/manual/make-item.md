[All chapters](../MANUAL.md)

# Make a new item

About 5 minutes.

There are two kinds of items. Some are only there so the game can check whether you have them, which is what this guide is for. Others [do something when you use them](item-effect.md).

Say you want a letter to deliver:

1. On **Projects**, tap **Game data** and choose **Items**.
2. Tap **Records**, then **+ Add**.
3. Give it a name and a description.
4. Set **Pocket** to Key Items.
5. Under **Flags**, tap **Add a flag…** and choose KeyItem, so it can't be sold or thrown away.
6. Tap **Save**.

<img src="../../src/manual/shots/make-item-new.webp" alt="A key item" width="300">

*A key item. Taken in v0.7.0.*

Then somebody has to want it:

1. Open the person it's for, tap **+ Insert**, then **Recipes**, then **Wants an item**.
2. Choose the item, and write what they say with it and without it.
3. Tap **Add to event**, then **Save & close**.

<img src="../../src/manual/shots/make-item-wants.webp" alt="Someone who takes the letter if you have it" width="300">

*Someone who takes the letter if you have it. Taken in v0.7.0.*

Its picture goes in **Art and sound**, under **Item icons**. It's 48 by 48, and its name is the item's ID.

If you want it to do something when the player uses it, like a better Potion, [that's the next guide](item-effect.md).

---

Before this: [Make a new move, and a TM for it](make-move.md)<br>
Next: [Make an item that does something](item-effect.md)<br>
[All chapters](../MANUAL.md)
