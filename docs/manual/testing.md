[All chapters](../MANUAL.md)

# Testing your game

## Walk test

This is built in, and it starts straight away. You walk around your real maps with working doors, ledges, messages, switches, music and wild Pokémon.

It doesn't do battles or menus, and it skips most scripts. When it gets to something it can't do, it makes a note and keeps going. Those notes also tell you about real problems, like a door that leads nowhere.

Its options let you walk through walls, put yourself somewhere else, and turn switches on. Nothing you do in there is saved.

## Play the game

This runs the actual game in JoiPlay on Android, or with `Game.exe` on Windows. [There's a guide for it](play.md).

## Check

**Check** reads the whole project and lists what it finds. Tap anything in the list to go to it. It looks for:

- Doors to maps or places that don't exist
- Pokémon, moves, items and trainers that are mentioned but aren't in the game data
- Missing character pictures
- People and items the player can't walk to
- Places where the player arrives and can't move

The last two are worked out from your tiles. It counts surfing and ledges, and it ignores trees and boulders that can be cleared. If it says you can't reach someone you put up on a cliff on purpose, that's fine. It's a warning, not an error.

It can't tell you whether your game is fun, or whether the third gym is too hard. You still have to play it.

## Find

Searches everything at once: dialogue, scripts and game data. You can also look up everywhere a switch, variable, common event or map gets used.

---

Before this: [Art, sound and game text](files.md)<br>
Next: [The to-do list](todo.md)<br>
[All chapters](../MANUAL.md)
