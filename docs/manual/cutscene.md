[All chapters](../MANUAL.md)

# Make a scene where someone walks up to you

About 8 minutes.

The scene isn't on the person. It's on the tile the player steps on, and it tells the person what to do. That's the trick to nearly every cutscene.

1. Put the person on the map first.
2. Tap **New event**, tap a tile the player has to cross in a straight line from them, and choose **Blank event**.
3. Tap **Properties**, scroll down to **Trigger**, and choose Player Touch.
4. Go back to **Commands**, tap **+ Insert**, then **Recipes**, then **Walk up to the player**.
5. Tap **Someone else** and choose the person. Write what they say, then tap **Add to event**.
6. Tap **+ Add command** and choose **Control Self Switch**. Leave it on A and ON, then tap **Done**.

<img src="../../src/manual/shots/cutscene-trigger.webp" alt="The scene starts when the player steps on the tile" width="300">

*The scene starts when the player steps on the tile. Taken in v0.7.0.*

<img src="../../src/manual/shots/cutscene-notice.webp" alt="The villager walks over and talks" width="300">

*The villager walks over and talks. Taken in v0.7.0.*

It would run every time they step there, so it needs an empty page to stop it:

1. Tap the three dots, then **+ Page**.
2. Under **Properties**, turn on **Self Switch**. Leave it on A.
3. Don't add any commands. Tap **Save & close**.

<img src="../../src/manual/shots/cutscene-empty.webp" alt="An empty second page, so it only happens once" width="300">

*An empty second page, so it only happens once. Taken in v0.7.0.*

To send them back where they came from, add **Walk somewhere** before the self switch. **Surprise** and **Pokémon cry** are in the same list.

If the path is two tiles wide, you need the scene on both of them, or the player can walk right past it. Use the same switch for both, not a self switch, or it'll happen twice.

---

Before this: [Block the road until something happens](guard.md)<br>
Next: [Count things, like finding three berries](counting.md)<br>
[All chapters](../MANUAL.md)
