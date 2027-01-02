/** What each guide says to do, in the same order. Keys are the pages in src/manual/guides.ts.
 * FILES holds the pictures and the plugin some of them bring in: Beach.png, front.png and CampCooking.zip. */
const FILES = globalThis.process?.env.FILES ?? "/tmp/demo";

export const GUIDES = {
  "first-changes": async ({ page, tap, shot, openMap, tapTile, home }) => {
    await shot("home", { mark: page.getByRole("button", { name: "Maps" }).last() });
    await openMap("Lappet Town");
    await tap("Tiles", 700);
    await page.locator(".tileset-palette canvas, [class*=tileset] canvas").first().click({ position: { x: 48, y: 16 } });
    await page.goBack();
    await tapTile(8, 5);
    await shot("painted", { mark: "Save all changes" });
    await tap("Save all changes", 900);
    await home();
  },
  starter: async ({ page, tap, shot, openMap, newEvent, choose, tapTile }) => {
    await openMap("Lappet Town");
    await newEvent(8, 7, "Starter Pokémon");
    await tap(page.getByText("Choose a Pokémon"));
    await choose("bulbasaur");
    await tap("+ New switch");
    await shot("switch");
    await tap("Add switch", 800);
    await shot("form");
    await tap("Make it", 1200);
    await newEvent(9, 7, "Starter Pokémon");
    await tap(page.getByText("Choose a Pokémon"));
    await choose("charmander");
    await tap(page.getByText("Choose a switch"));
    await choose("Chose a starter");
    await tap("Make it", 1200);
    
  },
  "gym-leader": async ({ page, tap, shot, openMap, newEvent, choose, words }) => {
    await openMap("Lappet Town");
    await newEvent(9, 7, "Gym leader");
    await tap(page.getByText("Choose a trainer"));
    await choose("brock");
    await words("Before the battle", "I'm the leader here.\nLet's see what you've got.");
    await words("After losing", "You earned this.");
    await page.getByLabel("Badge name").fill("Rock Badge");
    await shot("form");
    await tap(page.getByText("Nothing", { exact: true }));
    await choose("tm39");
    await tap("+ New switch");
    await tap("Add switch", 800);
    await words("Says afterwards", "Good luck out there.");
    await shot("switch");
    await tap("Make it", 1200);
  },
  "make-it-yours": async ({ page, tap, shot, database, data, field, tapTile, save }) => {
    await database("System");
    await shot("system", { mark: "Rename the game…" });
    await tap("Rename the game…");
    await page.getByRole("textbox").last().fill("Pokémon Lappet");
    await tap("Rename", 900);
    await tap("Choose on the map…", 900);
    await shot("start", { mark: "Use" });
    await tap("Use");
    await page.getByLabel("Starting X").fill("5");
    await save();
    await data("Settings");
    await field("Start Money").fill("5000");
    await save();
  },
  "new-route": async ({ page, tap, shot, pickTile, tapTile, dragTiles, save }) => {
    await tap("Create new map", 600);
    await page.getByLabel("Name").last().fill("Route 2");
    await page.getByLabel("Width").last().fill("11");
    await page.getByLabel("Height").last().fill("10");
    await shot("create", { mark: "Create" });
    await tap("Create", 1500);
    await tap("Edit map");
    await pickTile(0, 0); await tap("Fill"); await tapTile(5, 5);
    const box = async (tile, ...corners) => { await pickTile(...tile); await tap("More"); await tap("Rect"); await dragTiles(...corners); };
    await box([1, 0], 5, 0, 6, 9);
    await box([4, 0], 1, 3, 3, 6);
    await tap("Layer 2");
    await box([6, 0], 0, 0, 0, 9);
    await box([6, 0], 10, 0, 10, 9);
    await shot("painted");
    await save();
  },
  tileset: async ({ page, tap, shot, home, database, save, wait }) => {
    await tap("Art and sound", 900);
    await tap(page.locator("button", { hasText: "Tilesets" }).first());
    await page.locator("input[type=file]").last().setInputFiles(`${FILES}/Beach.png`);
    await shot("added", { mark: "Add" });
    await database("Tilesets");
    await tap("+ New", 900);
    const field = (what) => page.locator(`.db-detail-panel .db-field ${what}`).locator("visible=true").first();
    await field("input").fill("Beach");
    await tap(field("button"), 700);
    await tap(page.getByText("Beach", { exact: true }).last(), 1500);
    const tile = async (x) => { const heading = await page.getByText("Regular tiles", { exact: false }).last().boundingBox(), size = heading.width / 8; await page.mouse.click(heading.x + (x + 0.5) * size, heading.y + heading.height + size / 2); await wait(150); };
    for (const x of [2, 4, 5]) await tile(x);
    await shot("passage");
    await tap("Terrain Tag"); for (let i = 0; i < 7; i++) await tile(2);
    await tap("Priority"); await tile(5);
    await save();
    await home(); await tap("Create new map", 600); await page.getByLabel("Name").last().fill("Beach"); await page.getByRole("combobox").last().selectOption({ label: "002: Beach" }); await tap("Create", 1500);
  },
  music: async ({ page, tap, shot, home }) => {
    await tap("Map actions for Route 1"); await tap("Properties...", 700);
    await page.getByLabel("Auto-Play BGM").check();
    await tap(page.locator(".asset-choice").first(), 700);
    await shot("choose");
    await tap(page.getByText("Route 1", { exact: true }).last());
    await shot("map", { mark: "OK" });
    await tap("OK", 900);
  },
  "town-map": async ({ page, tap, shot, data, save }) => {
    await data("Town map");
    const box = await page.locator(".town-map-place").nth(2).boundingBox();
    await page.mouse.click(box.x + box.width * 2.5, box.y + box.height / 2);
    await tap("Name this square");
    await page.locator(".town-map-form").getByLabel("Name").fill("Turtle Island");
    await shot("square");
    await tap(page.getByText("Cannot fly here").first(), 1200);
    await page.locator("canvas").last().click({ position: { x: 300, y: 300 } });
    await shot("fly", { mark: "Use" }); await tap("Use"); await save();
    await data("World"); await tap("Browse PBS records"); await tap("+ Add Map", 700); await tap("Region Map", 900);
    const there = await page.locator(".town-map-named").last().boundingBox();
    await page.mouse.click(there.x + there.width / 2, there.y + there.height / 2); await shot("where"); await save();
  },
  "map-feel": async ({ page, tap, shot, data, field, save }) => {
    await data("World"); await tap("Browse PBS records"); await tap(page.getByRole("option", { name: /Hollow Cave/ }).first());
    await page.getByLabel("Dark (needs Flash)").check();
    await field("Environment").selectOption("Cave");
    await shot("cave");
    await tap("Browse PBS records"); await tap(page.getByRole("option", { name: /River Trail/ }).first());
    await field("Weather").selectOption("Rain");
    await page.getByText("Weather chance (%)").scrollIntoViewIfNeeded();
    await shot("weather");
    await save();
  },
  talking: async ({ page, tap, shot, openEvent, recipe }) => {
    await openEvent("Lappet Town", 7, 6);
    await tap(page.getByLabel("Edit dialogue").first());
    const box = page.getByLabel("Show Text dialogue lines");
    await box.fill("Hello, ");
    await tap("Player’s name"); await page.keyboard.type("! Have you tried the "); await tap("Red"); await page.keyboard.type("tall grass"); await tap("Normal colour"); await page.keyboard.type("?");
    await shot("text");
    await tap("OK");
    await tap("Save & close", 1200);
  },
  switches: async ({ page, tap, shot, openMap, newEvent, openEvent, choose }) => {
    await openMap("Lappet Town"); await newEvent(3, 7, "Person"); await page.locator(".event-maker").last().getByLabel("Says").fill("Have you met the villager yet?"); await tap("Make it", 1200);
    await openEvent("Lappet Town", 3, 7);
    await tap("Pages"); await shot("pages", { mark: page.getByLabel("Duplicate current event page") }); await tap("Duplicate current event page", 700); await tap("Properties");
    await tap(page.getByText("Switch 1", { exact: true })); await tap(page.getByText("[0001]", { exact: false }).last()); await choose("Met the villager"); await shot("switch");
    await tap("Commands"); await tap(page.getByLabel("Edit dialogue").first()); await page.getByLabel("Show Text dialogue lines").fill("You met her! She's nice, isn't she?"); await tap("OK"); await tap("Save & close", 1200);
  },
  guard: async ({ page, tap, shot, openMap, newEvent, words, openEvent, choose }) => {
    await openMap("Lappet Town"); await newEvent(10, 8, "Blocks the way");
    await words("Says", "Sorry, the road is closed.\nHave you seen the Professor?");
    await tap("+ New switch"); await page.getByRole("textbox").last().fill("Met the Professor"); await tap("Add switch", 800);
    await shot("form", { mark: "Make it" });
    await tap("Make it", 1200);
    await openEvent("Lappet Town", 7, 6); await tap(page.getByText("+ Add command").last()); await tap(page.getByText("Control Switches", { exact: true }).last(), 800);
    await tap("Switch: Starting over"); await choose("Met the Professor"); await shot("on", { mark: "Done" }); await tap("Done"); await tap("Save & close", 1200);
  },
  cutscene: async ({ page, tap, shot, openMap, newEvent, recipe }) => {
    await openMap("Lappet Town"); await newEvent(5, 6); await tap(page.getByText("Blank event"), 900);
    await tap("Properties"); await page.getByText("Trigger").first().scrollIntoViewIfNeeded(); await page.locator("select").last().selectOption({ label: "Player Touch" }); await shot("trigger"); await tap("Commands");
    await recipe("Walk up to the player"); await tap("Someone else"); await tap(page.getByText("Villager", { exact: true }).last()); await page.getByLabel("Says").last().fill("Wait!\nIt's not safe out there."); await shot("notice"); await tap("Add to event", 700);
    await tap(page.getByText("+ Add command").last()); await tap(page.getByText("Control Self Switch", { exact: true }).last(), 800); await tap("Done");
    await tap("Pages"); await tap("Add event page", 700); await tap("Properties"); await tap(page.getByText("Self Switch", { exact: true })); await shot("empty"); await tap("Save & close", 1200);
  },
  "town-services": async ({ page, tap, shot, openMap, newEvent, choose, data, field, save, wait }) => {
    await openMap("Your House"); await newEvent(3, 2, "Nurse"); await shot("nurse"); await tap("Make it", 1000);
    await newEvent(5, 2, "Shop"); await tap("+ Add an item"); await choose("potion"); await tap("+ Add an item"); await choose("pokeball"); await shot("shop"); await tap("Make it", 1000);
    await newEvent(1, 2, "Storage PC"); await tap("Make it", 1000);
    await data("World"); await tap("Browse PBS records"); await tap(page.getByRole("option", { name: /Your House/ }).first()); await tap(page.getByText("Not a Pokémon Center"), 1200); await tap("Use"); await save();
  },
  "special-pokemon": async ({ page, tap, shot, openMap, newEvent, choose, recipe }) => {
    await openMap("Hollow Cave"); await newEvent(5, 5, "Wild Pokémon"); await tap(page.getByText("Choose a Pokémon")); await choose("mewtwo");
    await page.getByLabel("Level").fill("50"); await tap(page.getByLabel("Picture: none"), 700); await tap(page.getByText("Cave beast"), 500); await shot("wild"); await tap("Make it", 1200);
    await openMap("Lappet Town");
    await newEvent(3, 8); await tap(page.getByText("Blank event"), 900); await recipe("Trade Pokémon");
    await tap(page.getByText("Choose", { exact: true }).first()); await choose("pidgey"); await tap(page.getByText("Choose", { exact: true }).first()); await choose("eevee");
    for (const [label, text] of [["Nickname of the one given", "Biscuit"], ["Trader's name", "Maya"], ["Asks", "Would you swap a Pidgey for my Eevee?"], ["After the trade", "Look after him!"], ["Every time after", "How's Biscuit going?"]]) await page.getByLabel(label).last().fill(text);
    await page.mouse.wheel(0, -2000); await shot("trade"); await tap("Add to event", 700); await tap("Save & close", 1200);
  },
  obstacles: async ({ tap, shot, openMap, newEvent }) => {
    await openMap("Route 1"); await newEvent(5, 5, "Small tree"); await tap("Make it", 1000); await newEvent(6, 5, "Cracked rock"); await tap("Make it", 1000); await newEvent(5, 3, "Boulder"); await tap("Make it", 1000); await newEvent(8, 4, "Berry patch"); await tap("Make it", 1000); await shot("map");
  },
  "make-move": async ({ page, tap, shot, add, field, save, data }) => {
    await add("Moves"); await field("Name").fill("Mud Bath"); await tap(field("Type")); await page.getByRole("searchbox").last().fill("GROUND"); await tap(page.getByText("GROUND", { exact: true }).last());
    await field("Category").selectOption("Special"); await field("Power").fill("65");
    await shot("new", { mark: "Same effect as another move…" });
    await tap("Same effect as another move…"); await page.getByRole("searchbox").last().fill("mudshot"); await tap(page.getByText("MUDSHOT", { exact: true }).last()); await shot("effect");
    await field("Description").fill("Throws mud that slows the target."); await save();
    await add("Items"); await field("Name").fill("TM101"); await field("Pocket").selectOption({ label: "TMs & HMs" }); await field("Field Use").selectOption("TM"); await tap(field("Move (TM/HM/TR)")); await page.getByRole("searchbox").last().fill("MUDBATH"); await tap(page.getByText("MUDBATH", { exact: true }).last()); await shot("tm"); await save();
  },
  "make-item": async ({ page, tap, shot, add, field, save, openMap, newEvent, recipe, choose }) => {
    await add("Items"); await field("Name").fill("Old Letter"); await field("Pocket").selectOption({ label: "Key Items" }); await field("Description").fill("A letter for someone in Lappet Town.");
    await tap(field("Flags")); await page.getByRole("searchbox").last().fill("KeyItem"); await tap(page.getByText("KeyItem", { exact: true }).last()); await page.getByText("New Item").count(); await shot("new"); await save();
    await openMap("Lappet Town"); await newEvent(3, 8); await tap(page.getByText("Blank event"), 900); await recipe("Wants an item");
    await tap(page.getByText("Choose", { exact: true }).first()); await choose("old letter"); await page.getByLabel("If they have it").last().fill("That's for me! Thank you."); await page.getByLabel("If not").last().fill("I'm waiting for a letter."); await shot("wants"); await tap("Add to event", 700); await tap("Save & close", 1200);
  },
  ability: async ({ page, tap, shot, add, field, home, save, wait }) => {
    await add("Abilities"); await field("Name").fill("Sea Legs"); await field("Description").fill("Powers up Water-type moves.");
    await field("What it does").selectOption("boosts"); await tap(field("Type of move")); await page.getByRole("searchbox").last().fill("WATER"); await tap(page.getByText("WATER", { exact: true }).last());
    await page.getByText("Type of move").scrollIntoViewIfNeeded(); await shot("boosts"); await save();
    await tap("Browse PBS records"); await tap("+ Add", 700); await field("Name").fill("Hover"); await field("What it does").selectOption("like"); await tap(field("Works like")); await page.getByRole("searchbox").last().fill("LEVITATE"); await tap(page.getByText("LEVITATE", { exact: true }).last());
    await page.getByText("Works like", { exact: true }).last().scrollIntoViewIfNeeded(); await shot("like"); await save();
    await home(); await tap("Scripts", 1500); await tap("New script"); await page.keyboard.type("My abilities"); await page.keyboard.press("Enter"); await wait(600); await page.getByText("My abilities", { exact: true }).last().click(); await wait(900);
    await page.locator(".cm-content").click(); await page.keyboard.insertText("Battle::AbilityEffects::DamageCalcFromUser.add(:LASTSTAND, proc { |ability, user, target, move, mults, power, type| mults[:attack_multiplier] *= 2 if user.hp == 1 })"); await shot("script"); await save();
  },
  "new-type": async ({ page, tap, shot, add, field, save }) => {
    await add("Types", "+ Add Type"); await field("Name").fill("Cosmic"); await tap("Make a label…"); await shot("new", { mark: "Add it to the pictures" });
    await tap("Add it to the pictures", 1500); await shot("made"); await tap(field("Weaknesses").page().getByRole("group", { name: "Weaknesses" }).getByText("DARK")); await save();
  },
  mega: async ({ page, tap, shot, data, add, field, save, wait }) => {
    await add("Items"); await field("Name").fill("Bulbasaurite"); await tap(field("Flags")); await page.getByRole("searchbox").last().fill("MegaStone"); await tap(page.getByText("MegaStone", { exact: true }).last()); await shot("stone"); await save();
    await data("Pokémon"); await tap("Forms"); await tap("+ Mega Evolution"); await shot("form");
    await tap(field("Mega Stone")); await page.getByRole("searchbox").last().fill("BULBASAURITE"); await tap(page.getByText("BULBASAURITE", { exact: true }).last());
    await field("ATK").fill("82"); await save();
    await page.getByText("Its pictures").click(); await page.getByText("Its pictures").scrollIntoViewIfNeeded(); await page.mouse.move(180, 400); await page.mouse.wheel(0, 600); await page.locator("input[type=file][aria-label*=front]").first().setInputFiles(`${FILES}/front.png`); await wait(600); await tap("Save it", 1500);
  },
  "add-plugin": async ({ page, tap, shot }) => {
    await tap("Plugins", 900); await page.locator("input[type=file]").last().setInputFiles(`${FILES}/CampCooking.zip`); await shot("look", { ms: 900 }); await tap(page.getByRole("button", { name: "Install", exact: true }).last(), 1500); await shot("installed");
  },

  "paint-map": async ({ page, tap, shot, openMap, dragTiles, tapTile, save }) => {
    await openMap("Lappet Town"); await tap("More"); await shot("more", { mark: ["More", "Select"] }); await tap("Select"); await dragTiles(2, 2, 5, 4); await shot("select", { mark: "Stamp" }); await tap("Stamp");
    await page.getByRole("textbox").last().fill("House"); await tap("Save stamp", 700); await tap("Done").catch(() => {});
  },
  person: async ({ page, tap, shot, openMap, newEvent, choose }) => {
    await openMap("Lappet Town"); await tap("Events layer"); await shot("new", { mark: "New event" }); await newEvent(3, 7, "Person");
    await page.locator(".event-maker").last().getByLabel("Says").fill("You look like you could use this."); await tap(page.getByText("Nothing", { exact: true })); await choose("potion"); await page.getByLabel("Says afterwards").fill("Good luck out there."); await shot("form"); await tap("Make it", 1000);
  },
  door: async ({ page, tap, shot, openMap, newEvent }) => {
    await openMap("Lappet Town"); await newEvent(6, 4, "Door"); await tap("Choose a place", 1200); await tap(page.getByLabel(/Choose another map/).last(), 500); await tap(page.locator("button", { hasText: "Your House" }).last(), 1200);
    await page.locator("canvas").last().click({ position: { x: 85, y: 100 } }); await shot("where", { mark: "Use" }); await tap("Use"); await shot("form"); await tap("Make it", 1000);
  },
  trainer: async ({ page, tap, shot, data, openMap, newEvent, choose, words }) => {
    await data("Trainers"); await tap("+ New trainer", 900); await page.getByLabel("Name").last().fill("Maya"); await tap(page.getByText("Choose a kind of trainer")); await choose("lass");
    await tap("Add Pokémon"); await choose("eevee"); await shot("team"); await tap("Add to the game", 2000);
    await openMap("Lappet Town"); await newEvent(9, 2, "Trainer"); await tap(page.getByText("Choose a trainer")); await choose("maya"); await words("Before the battle", "Want to see my Eevee?"); await words("After losing", "We'll train harder."); await shot("event"); await tap("Make it", 1200);
  },
  "new-pokemon": async ({ page, tap, shot, data, choose }) => {
    await data("Pokémon"); await tap("Browse PBS records"); await tap("+ New Pokémon", 900); await page.getByRole("dialog", { name: "New Pokémon" }).getByLabel("Name", { exact: true }).fill("Sprigloo"); await page.getByLabel("Choose the front picture").last().setInputFiles(`${FILES}/front.png`);
    await shot("new", { ms: 1200 });
    await tap(page.getByText("Choose a Pokémon").first()); await choose("chikorita"); await tap("Add to the game", 2500);
  },
  wild: async ({ page, tap, shot, data, save }) => {
    await data("Encounters"); await tap("+ Add Pokémon"); await tap("Pokémon: none"); await page.getByRole("searchbox").last().fill("EEVEE"); await tap(page.getByText("EEVEE", { exact: true }).last());
    await page.getByLabel("Share of encounters").last().fill("5"); await page.getByLabel("Lowest level").last().fill("3"); await page.getByLabel("Highest level").last().fill("4"); await shot("list"); await save();
  },
  draw: async ({ page, tap, shot }) => { await tap("Sprites", 1200); await tap(page.locator("button", { hasText: "Characters" }).last(), 900); await tap(page.locator("button", { hasText: "villager" }).first(), 1500); await shot("drawing"); },
  "make-character": async ({ page, tap, shot, wait }) => { await tap("Sprites", 1200); await tap("Make a character from two others", 1200); await page.getByLabel("Name").last().fill("NPC gardener"); await shot("maker"); await tap("Open it to save", 1500); await tap("Save", 1200); },
  connect: async ({ page, tap, shot, wait }) => {
    await tap("World", 1500); await tap("+ Add a map", 700); await tap(page.locator("button", { hasText: "River Trail" }).last(), 1200); await tap("↓"); await tap("↓"); await shot("move", { mark: "Put here" }); await tap("Put here", 1500); await wait(300);
  },
  play: async ({ page, tap, shot }) => { await tap("Play the game", 1200); await tap("A place I choose", 900); await page.locator("canvas").last().click({ position: { x: 100, y: 100 } }).catch(() => {}); await tap("Use", 900); await shot("place"); },
  "fix-text": async ({ page, tap, shot }) => { await tap("Game text", 2000); await tap("Replace", 700); await shot("replace"); },
  "undo-mess": async ({ page, tap, shot, home, openMap, pickTile, tapTile }) => { await tap("Save points", 900); await page.getByLabel("Name").last().fill("Before the gym"); await tap("Make one", 1500);
    await openMap("Lappet Town"); await pickTile(1, 0); await tapTile(8, 5); await tap("Save all changes", 900); await home(); await tap("Save points", 900); await tap(page.getByText("Before the gym").last(), 1500); await shot("back"); },
  "item-effect": async ({ page, tap, shot, add, field, save, data }) => {
    const choose = async (box, id) => { await tap(field(box)); await page.getByRole("searchbox").last().fill(id); await tap(page.getByText(id, { exact: true }).last()); };
    await add("Items"); await field("Name").fill("Big Potion"); await field("Pocket").selectOption({ label: "Medicine" }); await field("Buy Price").fill("900");
    await field("What it does").selectOption("heals"); await field("HP restored").fill("75"); await page.getByText("HP restored").scrollIntoViewIfNeeded(); await shot("heals"); await save();
    await add("Items"); await field("Name").fill("Lucky Ball"); await field("Pocket").selectOption({ label: "Poké Balls" }); await field("What it does").selectOption("like"); await choose("Works like", "ULTRABALL"); await page.getByText("Works like", { exact: true }).last().scrollIntoViewIfNeeded(); await shot("like"); await save();
    await add("Items"); await field("Name").fill("Wind Stone"); await field("Field Use").selectOption("OnPokemon"); await choose("Flags", "EvolutionStone"); await shot("stone"); await save();
  },
  evolve: async ({ page, tap, shot, data, save }) => {
    const choose = async (what, text) => { await tap(what); await page.getByRole("searchbox").last().fill(text); await tap(page.getByText(text, { exact: true }).last()); };
    await data("Pokémon"); await tap("Evolve"); await tap("+ Add Evolution"); await choose("Pokémon: none", "VENUSAUR"); await choose(page.getByRole("button", { name: "Method: Level" }).last(), "Item"); await page.getByLabel("Level, item or other detail").last().fill("LEAFSTONE"); await shot("add"); await save();
    await tap("Moves"); await page.locator("input[type=number]").locator("visible=true").nth(2).fill("5"); await choose("Move: VINEWHIP", "LEAFAGE"); await shot("moves"); await save();
  },
  player: async ({ page, tap, shot, data, save }) => {
    await data("Settings"); await page.getByText("Player 2").scrollIntoViewIfNeeded(); await page.mouse.move(180, 400); await page.mouse.wheel(0, 260); await page.waitForTimeout(600);
    await tap("Walk Charset: trainer_POKEMONTRAINER_Leaf", 900); await shot("choose"); await tap(page.getByText("villager", { exact: true }).last()); await shot("pictures"); await save();
  },
  opening: async ({ page, tap, shot, home, newEvent, recipe, database, save }) => {
    await tap("Create new map", 600); await page.getByLabel("Name").last().fill("Opening"); await tap("Create", 1500); await tap("Edit map");
    await newEvent(5, 5); await tap(page.getByText("Blank event"), 900); await tap("Properties"); await page.getByText("Trigger").first().scrollIntoViewIfNeeded(); await page.locator("select").last().selectOption({ label: "Autorun" }); await shot("trigger"); await tap("Commands");
    await tap("+ Insert"); await tap(page.getByText("Show Text", { exact: true }).last(), 700); await page.getByLabel("Show Text dialogue lines").fill("Welcome to the world of Pokémon!"); await tap("OK");
    await recipe("Who the player is"); await shot("who"); await tap("Add to event", 700);
    await tap(page.getByText("+ Add command").last()); await tap(page.getByText("Transfer Player", { exact: true }).last(), 900); await tap("Choose on map", 1000);
    await tap(page.getByLabel(/Choose another map/).last(), 500); await tap(page.locator("button", { hasText: "Your House" }).last(), 1200); await page.locator("canvas").last().click({ position: { x: 85, y: 100 } }); await tap("Use", 700); await shot("transfer", { mark: "Done" }); await tap("Done"); await tap("Save & close", 1200);
    await database("System"); await page.getByLabel("Starting map").selectOption({ label: "007: Opening" }); await page.getByLabel("Starting X").fill("2"); await page.getByLabel("Starting Y").fill("2"); await shot("start"); await save();
  },
  counting: async ({ page, tap, shot, openMap, newEvent, choose, openEvent }) => {
    await openMap("Lappet Town"); await newEvent(3, 8, "Item"); await tap("Choose an item"); await choose("bluk"); await tap("Make it", 1200);
    await openEvent("Lappet Town", 3, 8); await tap(page.getByText("+ Add command").first()); await tap(page.getByText("Control Variables", { exact: true }).last(), 900); await tap("Variable: Temp Pokémon choice"); await choose("Coins found");
    await page.locator("select").filter({ hasText: "+=" }).last().selectOption("+="); await page.locator("input[type=number]").locator("visible=true").last().fill("1"); await shot("add", { mark: "Done" }); await tap("Done"); await tap("Save & close", 1200);
    await newEvent(3, 7); await tap(page.getByText("Blank event"), 900); await tap("+ Insert"); await tap(page.getByText("Conditional Branch", { exact: true }).last(), 900); await page.locator("select").filter({ hasText: "Variable" }).last().selectOption({ label: "Variable" }); await tap("Variable: Temp Pokémon choice"); await choose("Coins found");
    await page.locator("select").filter({ hasText: ">=" }).last().selectOption(">="); await page.locator("input[type=number]").locator("visible=true").last().fill("3"); await shot("check", { mark: "Done" }); await tap("Done");
    await tap(page.getByText("+ Add command").first()); await tap(page.getByText("Show Text", { exact: true }).last(), 700); await page.getByLabel("Show Text dialogue lines").fill("You found \\v[6] of them!"); await tap("OK"); await tap("Save & close", 1200);
  },
  reuse: async ({ page, tap, shot, database, save, openMap, newEvent, choose }) => {
    await database("Common Events"); await tap("+ New", 900); await page.locator(".db-detail-panel .db-field input").locator("visible=true").first().fill("Bus stop"); await tap(page.getByText("+ Add command").last()); await tap(page.getByText("Show Text", { exact: true }).last(), 700); await page.getByLabel("Show Text dialogue lines").fill("The next bus is in ten minutes."); await tap("OK"); await shot("common"); await save();
    await openMap("Lappet Town"); await newEvent(3, 8); await tap(page.getByText("Blank event"), 900); await tap("+ Insert"); await page.getByPlaceholder("Search commands...").fill("common"); await tap(page.getByText("Call Common Event", { exact: true }).last(), 900); await tap("Common event: Fishing"); await choose("Bus stop"); await shot("call", { mark: "Done" }); await tap("Done"); await tap("Save & close", 1200);
  },
  fonts: async ({ page, tap, shot, database, home }) => {
    await tap("Art and sound", 900); await tap(page.locator("button", { hasText: "Fonts" }).first()); await page.locator("input[type=file]").last().setInputFiles(`${FILES}/ComicRelief.ttf`); await shot("added", { ms: 900 });
    await database("System"); await page.getByLabel("Font for messages and menus").selectOption("Comic Relief"); await shot("chosen", { ms: 900 });
  },
};
