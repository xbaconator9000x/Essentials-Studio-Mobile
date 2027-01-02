[All chapters](../MANUAL.md)

# Make a new move, and a TM for it

About 8 minutes.

What a move does comes from its function code, and that points to a piece of script. You don't have to write one. You can borrow it from a move that already does what you want.

1. On **Projects**, tap **Game data** and choose **Moves**.
2. Tap **Records**, then **+ Add**.
3. Give it a name. The internal ID fills itself in.
4. Set the type, category, power and accuracy.
5. Tap **Same effect as another move…** and choose one. It copies the effect, its chance and who it can hit. If it should only do damage, skip this.
6. If the user touches the target, tap **Add a flag…** and choose Contact.
7. Write a description and tap **Save**.

<img src="../../src/manual/shots/make-move-new.webp" alt="A new move with its type and power" width="300">

*A new move with its type and power. Taken in v0.7.0.*

<img src="../../src/manual/shots/make-move-effect.webp" alt="After copying the effect of Mud Shot, which always lowers Speed" width="300">

*After copying the effect of Mud Shot, which always lowers Speed. Taken in v0.7.0.*

Now the TM:

1. Choose **Items** from the list at the top, tap **Records**, then **+ Add**.
2. Name it. Essentials goes up to TM100 already, so start at TM101.
3. Set **Pocket** to TMs & HMs and **Field Use** to TM.
4. Choose your move under **Move (TM/HM/TR)** and tap **Save**.

<img src="../../src/manual/shots/make-move-tm.webp" alt="A TM for the new move" width="300">

*A TM for the new move. Taken in v0.7.0.*

Nobody can learn it yet. Open each Pokémon that should, and add the move to **Tutor Moves** on the **Base** tab. That list is for TMs as well, even though the name doesn't say so. If they should learn it by levelling up, that's on the **Moves** tab.

It also needs an animation, or the game will use a plain one for its type.

---

Before this: [Make a gym leader who gives a badge](gym-leader.md)<br>
Next: [Make a new item](make-item.md)<br>
[All chapters](../MANUAL.md)
