[All chapters](../MANUAL.md)

# Events

An event is anything on the map that does something: people, doors, items, signs, or a cutscene that plays by itself.

Choose the **Events** layer and tap an event to open it. To make one, tap **New event** and then a tile. You'll get a list of the common ones, and each has a short form. There's also **Blank event** if you'd rather build it yourself.

## Pages

An event can have a few pages, and only one runs at a time. The game starts at the last page and works backwards until it finds one whose conditions are met.

That's why an item ball has two. The first gives you the item and turns on a self switch. The second needs that self switch and is empty, so the ball's gone when you come back.

If an event is doing the wrong thing, check the page order and the conditions before you touch anything else.

## Commands and recipes

Tap the insert button in an event to add a command. There are three tabs:

- **Commands** has everything in RPG Maker XP. The ones Essentials doesn't use are marked, so you don't waste time on them.
- **Recipes** are short forms for things like a yes or no question, a trade, a move tutor, counting things, or checking for badges.
- **Yours** has pieces you've kept from your own events. Select some commands and choose **Save for later**, then drop them into any other event.

## Switches

A switch is on or off for the whole game. A self switch belongs to one event, which is what you want for most things. Use a normal switch when something in one place has to change something somewhere else, like a guard who moves after you beat the gym.

To see where a switch gets used, open **Find** on **Projects** and choose **Switch**.

---

Before this: [The map editor](maps.md)<br>
Next: [World view and the town map](world.md)<br>
[All chapters](../MANUAL.md)
