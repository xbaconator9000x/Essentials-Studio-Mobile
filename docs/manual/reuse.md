[All chapters](../MANUAL.md)

# Use the same event in lots of places

About 4 minutes.

If ten bus stops all do the same thing, don't make it ten times. Make a common event once and have the others run it. Then when you want to change it, you change it once.

1. On **Projects**, tap **Database** and choose **Common Events**.
2. Tap **+ New** and give it a name.
3. Leave **Trigger** on None, so it only runs when something asks for it.
4. Add the commands, the same way you would in any event, then tap **Save**.

<img src="../../src/manual/shots/reuse-common.webp" alt="A common event for a bus stop" width="300">

*A common event for a bus stop. Taken in v0.8.0.*

Then wherever you want it:

1. Make an event on the map and tap **+ Insert**.
2. Search for common and choose **Call Common Event**.
3. Choose yours and tap **Done**.

<img src="../../src/manual/shots/reuse-call.webp" alt="Each bus stop just runs the same one" width="300">

*Each bus stop just runs the same one. Taken in v0.8.0.*

Common events don't have self switches, because they don't belong to one place on a map. If something should only happen once, either keep that part in the event itself or use a normal switch.

If you only want a copy to start from, and you'll change each one, use **Save for later** instead. Those turn up under **Yours**.

---

Before this: [Count things, like finding three berries](counting.md)<br>
Next: [Make a Pokémon Center and a shop](town-services.md)<br>
[All chapters](../MANUAL.md)
