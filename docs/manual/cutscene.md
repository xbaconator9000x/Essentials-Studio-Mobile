[All chapters](../MANUAL.md)

# Make a scene where someone walks up to you

About 8 minutes.

In RPG Maker, the scene isn't on the person. It's on the tile the player steps on, and it tells the person what to do. That's the trick to nearly every cutscene, and the app sets up both halves for you.

1. Open the map, tap **Events layer**, then **New event**.
2. Tap the tile where it should start, then choose **Scene**.
3. Choose their picture, then tap **Choose a tile** and pick where they stand. Don't leave a sign or a fence in the way, because they can't walk around it.
4. If the path is more than one tile wide, set **Tiles that start it** to cover all of it. Otherwise the player can walk right past.
5. Write what they say. Each line is its own message box.
6. Under **Then**, choose whether they walk off or stay.
7. Tap **Make and try it**.

<img src="../../src/manual/shots/cutscene-form.webp" alt="Everything about the scene is on one form" width="300">

*Everything about the scene is on one form. Taken in v0.8.0.*

<img src="../../src/manual/shots/cutscene-after.webp" alt="It starts on any of these tiles, and they only walk off once" width="300">

*It starts on any of these tiles, and they only walk off once. Taken in v0.8.0.*

It only happens once. They can battle the player or give them something first as well. If the bag is full, it'll happen again next time, so nobody misses out on the item.

If something else needs to know it's over, like [someone blocking the road](guard.md), use **Switch to turn on**.

## If you want it to do more

What you've made are two normal events, so you can open either one and change it. The one on the ground has the commands. Tap **+ Insert**, then **Recipes**, and look under Scenes for **Surprise**, **Walk somewhere** and **Pokémon cry**.

To start it as soon as the player arrives, choose **When the map opens** instead. That's the one you want inside a building.

---

Before this: [Block the road until something happens](guard.md)<br>
Next: [Count things, like finding three berries](counting.md)<br>
[All chapters](../MANUAL.md)
