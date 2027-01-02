[All chapters](../MANUAL.md)

# Make the opening of your game

About 10 minutes.

The opening is a small map with one event on it. The game starts there, the event runs by itself, and then it sends the player to their bedroom.

1. On **Projects**, tap **New map** and call it something like Opening. It can stay empty.
2. Tap **Edit map**, choose the **Events** layer, tap **New event** and then any tile. Choose **Blank event**.
3. Tap **Properties**, scroll to **Trigger** and choose Autorun.
4. Go back to **Commands** and add a **Show Text** for your welcome.
5. Tap **+ Insert**, then **Recipes**, then **Who the player is**. It asks which character they are, then lets them type a name.
6. Tap **+ Add command** and choose **Transfer Player**. Tap **Choose on map** and pick where they wake up.
7. Tap **Done**, then **Save & close**.

<img src="../../src/manual/shots/opening-trigger.webp" alt="The event runs as soon as the game starts" width="300">

*The event runs as soon as the game starts. Taken in v0.7.0.*

<img src="../../src/manual/shots/opening-who.webp" alt="Choosing a character and a name" width="300">

*Choosing a character and a name. Taken in v0.7.0.*

<img src="../../src/manual/shots/opening-transfer.webp" alt="Off to their bedroom" width="300">

*Off to their bedroom. Taken in v0.7.0.*

Now make the game start there. In **Database**, under **System**, set **Where the game starts** to your new map and tap **Save**.

<img src="../../src/manual/shots/opening-start.webp" alt="The game starts on the Opening map" width="300">

*The game starts on the Opening map. Taken in v0.7.0.*

Always finish with the transfer. An Autorun event goes again and again until the player leaves the map or something turns it off, so without it they'd never get out.

The player can't run and doesn't have a Pokédex until you say so. When someone gives them those, add a **Script** command to that event. For v20 and newer it's `$player.has_running_shoes = true` and `$player.has_pokedex = true`.

---

Before this: [Change what the player looks like](player.md)<br>
Next: [Play your game on your phone](play.md)<br>
[All chapters](../MANUAL.md)
