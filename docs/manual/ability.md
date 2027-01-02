[All chapters](../MANUAL.md)

# Make a new ability

About 6 minutes.

An ability is a name and a description, plus something in the scripts that makes it work. People usually get the first half done and wonder why nothing happens. The app can do the second half for the common ones.

1. On **Projects**, tap **Game data** and choose **Abilities**.
2. Tap **Records**, then **+ Add**. Give it a name and a description.
3. Under **What it does**, choose what you want.
4. Tap **Save**, then give the ability to some Pokémon on their **Base** tab.

There are three to choose from:

- **Powers up moves of a type** makes them do half as much damage again. Tick the box underneath if it should only work on low HP, like Blaze does.
- **Heals from moves of a type** works like Water Absorb, for any type you choose.
- **The same as another ability** copies one that's already in the game.

<img src="../../src/manual/shots/ability-boosts.webp" alt="Sea Legs powers up Water moves" width="300">

*Sea Legs powers up Water moves. Taken in v0.8.0.*

<img src="../../src/manual/shots/ability-like.webp" alt="Hover does whatever Levitate does" width="300">

*Hover does whatever Levitate does. Taken in v0.8.0.*

What you choose goes into a plugin called Essentials Studio effects, and the game sets it up the next time you playtest. Leave the other abilities on **Only what the game's scripts say**, because they already work.

## If it needs to do something else

Then it needs a bit of script. Leave **What it does** alone for that one.

1. On **Projects**, tap **Scripts**, then the magnifying glass. Search for an ability that's close, with a colon in front, like `:STEELWORKER`.
2. Read how that one is written.
3. Go back to the list and tap **+**. Call the new script something like My abilities.
4. Write yours in it, then tap **Save**.

This one is for v21.1. It doubles the damage while the Pokémon has 1 HP left: `Battle::AbilityEffects::DamageCalcFromUser.add(:LASTSTAND, proc { |ability, user, target, move, mults, power, type| mults[:attack_multiplier] *= 2 if user.hp == 1 })`

<img src="../../src/manual/shots/ability-script.webp" alt="The script for an ability called Last Stand" width="300">

*The script for an ability called Last Stand. Taken in v0.8.0.*

Keep your code in a script of its own. If you change the ones that came with Essentials, you'll have to do it all again when you update.

---

Before this: [Make an item that does something](item-effect.md)<br>
Next: [Add a new type](new-type.md)<br>
[All chapters](../MANUAL.md)
