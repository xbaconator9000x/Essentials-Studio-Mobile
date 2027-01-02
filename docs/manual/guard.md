[All chapters](../MANUAL.md)

# Block the road until something happens

About 6 minutes.

This is the guard who won't let you out of town until you've done something. He's really just standing in a gap, and a switch gets rid of him.

1. Open the map, tap **Edit map** and choose the **Events** layer.
2. Tap **New event**, then tap a tile in a gap the player can't walk around.
3. Choose **Blocks the way** and write what he says.
4. Leave it on **Once a switch is on**, tap **+ New switch** and name it after what the player has to do.
5. Tap **Make it**.

<img src="../../src/manual/shots/guard-form.webp" alt="A guard who waits for the player to meet the Professor" width="300">

*A guard who waits for the player to meet the Professor. Taken in v0.7.0.*

Now something needs to turn it on:

1. Tap the person who matters, and tap **+ Add command** at the end of their commands.
2. Choose **Control Switches**, then tap the switch and choose yours.
3. Tap **Done**, then **Save & close**.

<img src="../../src/manual/shots/guard-on.webp" alt="Turning the switch on after talking to someone" width="300">

*Turning the switch on after talking to someone. Taken in v0.7.0.*

If you only care about badges, choose **With enough badges** and set how many. You don't need a switch for that. The player talks to him, and he leaves if they have enough.

Use **Make and try it**, then try to walk around him. It's nearly always one tile you forgot.

---

Before this: [Make people say something different later](switches.md)<br>
Next: [Make a scene where someone walks up to you](cutscene.md)<br>
[All chapters](../MANUAL.md)
