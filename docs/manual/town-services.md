[All chapters](../MANUAL.md)

# Make a Pokémon Center and a shop

About 8 minutes.

Both are inside maps with a couple of people in them. Make the map first, then [put a door on it](door.md).

1. Open the inside map, tap **Edit map** and choose the **Events** layer.
2. Tap **New event**, tap the tile behind the counter, and choose **Nurse**.
3. Tap **Make it**. She offers to heal, and the player comes back here if they lose a battle.
4. Do the same with **Storage PC**, on the tile with the computer.
5. For the shop, choose **Shop** and use **+ Add an item** for everything it sells.

<img src="../../src/manual/shots/town-services-nurse.webp" alt="The nurse" width="300">

*The nurse. Taken in v0.7.0.*

<img src="../../src/manual/shots/town-services-shop.webp" alt="A shop that sells two things" width="300">

*A shop that sells two things. Taken in v0.7.0.*

If there's a counter between her and the player, its tile needs the **Counter Flag**, or they can't talk to her over it. That's in **Database**, under **Tilesets**.

There's one more thing, and it's for the move Teleport. In **Game data** under **World**, choose the map inside the Pokémon Center and find **Where Teleport takes you**. Choose the tile outside, in front of the door.

Prices aren't set in the shop. They belong to the item, so if you change what a Potion costs, it changes in every shop.

---

Before this: [Use the same event in lots of places](reuse.md)<br>
Next: [Let the player choose a starter](starter.md)<br>
[All chapters](../MANUAL.md)
