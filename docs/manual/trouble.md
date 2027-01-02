[All chapters](../MANUAL.md)

# When something goes wrong

## My ZIP won't import

Read what the message says first, because it's usually specific. The common ones are a ZIP that didn't finish downloading, a game with its data locked in `Game.rgssad`, or a version of Essentials that's too old.

## My changes aren't in the game

- Did you **Save** and then **Export ZIP**? You need both.
- Did you unpack the new ZIP, or open your old folder?
- If it's game data, have you playtested it from RPG Maker XP since? That's when the PBS files get read.

## The player can't walk somewhere

Open the map, tap the eye, and turn on **Collision**. If a tile is blocking and it shouldn't be, change it in **Database** under **Tilesets**. That changes it on every map that uses the tileset.

## An event won't start

Check what sets it off. Most people use the action button. Cutscenes usually run by themselves, and the last command should turn on a switch so it doesn't run again forever. Then check the page order.

## The player is stuck after a cutscene

Something is still running. It's nearly always an event that starts by itself and never turns itself off.

## The screen went black

Something faded out and nothing faded back in. Look for a fade or a screen tint with no matching one after it.

## The game won't start after I installed a plugin

Go to **Plugins** and turn it off. If that doesn't fix it, go back to the save point that was made before you installed it.

## It's the app that's broken

Tap **Report a problem** in **Settings**. It fills in your version and phone for you. Tell me what you were doing when it happened, and add a screenshot if you can. You need a free GitHub account, and anyone can read what you post there.

---

Before this: [Scripts and plugins](plugins.md)<br>
Next: [What the words mean](words.md)<br>
[All chapters](../MANUAL.md)
