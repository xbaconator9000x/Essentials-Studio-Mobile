[All chapters](../MANUAL.md)

# Make a new trainer and put them on a route

About 8 minutes.

There are two halves to this. The trainer and their team live in the game data, and the event on the map just points to them.

First, the trainer:

1. On **Projects**, tap **Game data**, then choose **Trainers** from the list at the top.
2. Tap **Records**, then **+ New trainer**.
3. Give them a name. Use **Existing kind** for something like a Camper that's already in your game, or **New kind** to make your own and choose its pictures.
4. Tap **Add Pokémon** and build the team. You'll see what each one knows at that level, and what the whole team is weak to.
5. Write what they say when they lose, then tap **Add to the game**.

<img src="../../src/manual/shots/trainer-team.webp" alt="A new trainer with one Pokémon" width="300">

*A new trainer with one Pokémon. Taken in v0.7.0.*

Then put them on the map:

1. Open the map, tap **Edit map** and choose the **Events** layer.
2. Tap **New event**, tap the tile, and choose **Trainer**.
3. Choose the trainer you just made.
4. Choose how far away they can spot the player, and what they say before and after.
5. Tap **Make and try it**. The walk test doesn't do battles, but it'll show you whether they notice you.

<img src="../../src/manual/shots/trainer-event.webp" alt="Putting her on the map" width="300">

*Putting her on the map. Taken in v0.7.0.*

---

Before this: [Choose which wild Pokémon live on a map](wild.md)<br>
Next: [Make a gym leader who gives a badge](gym-leader.md)<br>
[All chapters](../MANUAL.md)
