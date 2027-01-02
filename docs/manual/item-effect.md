[All chapters](../MANUAL.md)

# Make an item that does something

About 8 minutes.

If an item only needs to be in the bag, [this is the guide you want](make-item.md). This one is for items that do something when they're used.

Start the same way for all of them. On **Projects**, tap **Game data**, choose **Items**, tap **Records**, then **+ Add**, and give it a name.

For a potion of your own:

1. Set **Pocket** to Medicine and give it a **Buy Price**.
2. Under **What it does**, choose **Restores HP**.
3. Set how much under **HP restored**, then tap **Save**.

<img src="../../src/manual/shots/item-effect-heals.webp" alt="A potion that restores 75 HP" width="300">

*A potion that restores 75 HP. Taken in v0.8.0.*

For something that works like an item you already have:

1. Choose **The same as another item**.
2. Tap **Works like** and choose it. How it can be used and its flags come along too.
3. Change the name, price and description to suit, then tap **Save**.

<img src="../../src/manual/shots/item-effect-like.webp" alt="A ball that catches as well as an Ultra Ball" width="300">

*A ball that catches as well as an Ultra Ball. Taken in v0.8.0.*

That works for potions, Poké Balls, berries, repels and most held items.

For a new evolution stone:

1. Set **Used outside battle** to On a Pokémon.
2. Under **Flags**, tap **Add a flag…** and choose EvolutionStone.
3. Tap **Save**, then [set up who evolves with it](evolve.md).

<img src="../../src/manual/shots/item-effect-stone.webp" alt="An evolution stone only needs a flag" width="300">

*An evolution stone only needs a flag. Taken in v0.8.0.*

The flag is all a stone needs. The evolutions themselves are on the Pokémon, not on the item.

Anything that does a completely new thing still needs a script. What you make here is kept in the Essentials Studio effects plugin, so use **Play the game** to test it. A walk test doesn't have a bag.

---

Before this: [Make a new item](make-item.md)<br>
Next: [Make a new ability](ability.md)<br>
[All chapters](../MANUAL.md)
