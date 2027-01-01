#!/usr/bin/env node
/**
 * The built web app in a real browser at phone size: import a project ZIP, paint, save,
 * export, then reopen with no network. Usage: node scripts/webapp-smoke.mjs project.zip
 * Build it first with `npm run build:webapp`, with the same WEB_BASE if it has one.
 */
import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { launch } from "./smoke-browser.mjs";

const zip = resolve(process.argv[2] ?? "");
const port = 4179;
const url = `http://127.0.0.1:${port}${process.env.WEB_BASE ?? "/"}`;
const temporary = mkdtempSync(join(tmpdir(), "webapp-smoke-"));
const evidence = process.env.WEBAPP_EVIDENCE_DIR ?? temporary;
mkdirSync(evidence, { recursive: true });

const compare = `
import json, sys, zipfile
def read(path):
    z = zipfile.ZipFile(path); files = {n: z.read(n) for n in z.namelist() if not n.endswith("/")}
    root = next(n for n in files if n.endswith("Game.rxproj"))[:-len("Game.rxproj")]
    return {n[len(root):]: data for n, data in files.items()}
a, b = read(sys.argv[1]), read(sys.argv[2])
print(json.dumps({"changed": sorted(n for n in a if n in b and a[n] != b[n]), "missing": sorted(set(a) - set(b)), "added": sorted(set(b) - set(a))}))
`;

const pluginFile = join(temporary, "bag.zip");
execFileSync("python3", ["-I", "-c", `
import sys, zipfile
z = zipfile.ZipFile(sys.argv[1], "w")
z.writestr("Bag/meta.txt", "Name = Fancy Bag\\nVersion = 1.0\\nRequires = Handy Tools,1.1\\n")
z.writestr("Bag/001_Bag.rb", "# A plugin")
z.writestr("PBS/items_bag.txt", "# Its items")
z.close()
`, pluginFile]);

const server = spawn("node", ["node_modules/vite/bin/vite.js", "preview", "--mode", "web", "--outDir", "dist-web",
  "--port", String(port), "--strictPort", "--host", "127.0.0.1"], { stdio: ["ignore", "ignore", "inherit"] });
let context;
try {
  for (let tries = 0; ; tries++) {
    if (await fetch(url).then((reply) => reply.ok, () => false)) break;
    if (server.exitCode !== null || tries > 100) throw new Error("The web app did not start");
    await new Promise((done) => setTimeout(done, 100));
  }
  context = await launch(join(temporary, "profile"));
  const page = context.pages()[0] ?? await context.newPage();
  page.setDefaultTimeout(20_000);
  const errors = [];
  page.on("pageerror", (error) => errors.push(String(error)));
  const button = (name) => page.getByRole("button", { name, exact: true });
  const shot = (name) => page.screenshot({ path: join(evidence, `webapp-${name}.png`) });

  await page.goto(url);
  await page.getByLabel("Choose Essentials Project ZIP").first().setInputFiles(zip);
  await page.getByText("Game data").first().waitFor({ timeout: 90_000 });
  await shot("home");

  // Paint one tile with the second tile of the tileset.
  await button("Maps").click();
  await button("Edit map").click();
  await button("Open tile palette").click();
  const tiles = await page.locator(".tileset-canvas").boundingBox();
  await page.touchscreen.tap(tiles.x + tiles.width * 1.5 / 8, tiles.y + tiles.width * 0.5 / 8);
  await button("Hide tile palette").click();
  await page.touchscreen.tap(20, 130);
  await button("Save all changes").click();
  await page.locator(".app-mobile-workspace-bar [role=status]", { hasText: "Saved" }).waitFor();
  await shot("map");

  // Back closes what is on top and never leaves the app from inside a screen.
  await button("Projects").click();
  await page.goBack();
  await page.locator(".project-home-editors button", { hasText: "Database" }).click();
  await page.getByRole("combobox", { name: "Database category" }).selectOption("System");
  await page.locator(".db-names-button", { hasText: "Switches" }).click();
  const switches = page.getByRole("dialog", { name: "Switches" });
  await switches.waitFor();
  await page.goBack();
  await switches.waitFor({ state: "hidden" });
  assert.ok(await page.locator(".db-editor").isVisible(), "Back must close the switch list but not the database");
  await page.goBack();
  await page.locator(".db-editor").waitFor({ state: "hidden" });

  // Asking for another map shows the map list, even on a small phone.
  await button("Maps").click();
  await button("Choose another map").click();
  await page.waitForTimeout(200);
  const row = await page.locator(".map-tree-panel").getByText("[001]").first().boundingBox();
  const bar = await button("Settings").boundingBox();
  assert.ok(row.y + row.height < bar.y, `The first map must be in view, not at ${row.y}`);

  // A walk test opens on the map, answers to the pad, and closes with Back. The export below shows it changed nothing.
  await button("Maps").click();
  await button("Walk test").click();
  const walk = page.getByRole("dialog", { name: "Walk test" });
  await walk.locator(".walk-pad").waitFor();
  const place = () => walk.locator(".walk-test-where span").innerText();
  const from = await place();
  const pad = await walk.locator(".walk-pad-directions").boundingBox();
  let walked = false;
  for (const [x, y] of [[0.8, 0.5], [0.5, 0.8], [0.2, 0.5], [0.5, 0.2]]) {
    await page.mouse.move(pad.x + pad.width * x, pad.y + pad.height * y);
    await page.mouse.down();
    await page.waitForTimeout(700);
    await page.mouse.up();
    if (walked = await place() !== from) break;
  }
  assert.ok(walked, `Holding the pad must walk from ${from}`);
  await shot("walk-test");
  await page.goBack();
  await walk.waitFor({ state: "hidden" });

  // A save point, then an event made from a form, which going back has to undo.
  await button("Projects").click();
  await button("Save points").click();
  await page.locator(".save-points-make input").fill("Before the sign");
  await button("Make one").click();
  await page.locator(".save-points-row", { hasText: "Before the sign" }).waitFor();
  await page.goBack();

  await button("Maps").click();
  const editing = button("Edit map");
  if (await editing.count()) await editing.click();
  await button("Events layer").click();
  await button("Place new map event").click();
  const mapBox = await page.getByLabel("Map tile editing canvas").boundingBox();
  await page.mouse.click(mapBox.x + 16, mapBox.y + 32 + 16);
  await page.locator(".event-maker-kinds button", { hasText: "Sign" }).click();
  await page.locator(".event-maker textarea").fill("Mind the grass.");
  await shot("event-maker");
  await button("Make it").click();
  await page.locator(".event-maker").waitFor({ state: "hidden" });

  // Its words changed from the list of everything in the game, then a recipe put in the same event.
  await button("Projects").click();
  await page.locator(".project-home-editors button", { hasText: "Game text" }).click();
  await page.getByLabel("Search the text").fill("mind the");
  await page.locator(".game-text-words", { hasText: "Mind the grass." }).click();
  await page.locator(".game-text-line textarea").fill("Mind the very long grass beside the river, and whatever happens to live in it.");
  await shot("game-text");
  await button("Save").click();
  await page.getByText("1 line saved.").waitFor({ timeout: 30_000 });
  await button("Translate").click();
  const [sheet] = await Promise.all([page.waitForEvent("download"), button("Save a file").click()]);
  // Some builds of Safari's engine put _ where a space was.
  assert.match(sheet.suggestedFilename(), /[ _]text\.csv$/);
  await page.goBack();
  await page.locator(".game-text-place").click();
  await page.locator(".event-command-insert").click();
  await button("Recipes").click();
  await page.locator(".event-maker-kinds button", { hasText: "Yes or no question" }).click();
  await page.locator(".recipe-picker textarea").first().fill("Did you mind it?");
  await shot("recipe");
  await button("Add to event").click();
  await page.locator(".event-command-list", { hasText: "Did you mind it?" }).waitFor();
  await button("Save & close").click();
  await page.locator(".game-text-words", { hasText: "Mind the very long grass" }).waitFor();
  await page.getByLabel("Search the text").fill("did you");
  await page.locator(".game-text-words", { hasText: "Did you mind it?" }).waitFor();
  await page.goBack();
  await button("Maps").click();
  if (await button("Edit map").count()) await button("Edit map").click();

  // A piece of the map kept as a stamp, then put down again.
  await button("Layer 1").click();
  await button("Show more paint tools").click();
  await button("Use select map tool").click();
  await button("Select all").click();
  await button("Save selection as a stamp").click();
  await page.locator(".stamps-save input").fill("Everything");
  await button("Save stamp").click();
  await button("Change").click();
  await button("Use Everything").waitFor();
  await shot("stamps");
  await page.goBack();

  // A plugin that needs another says so, and installs.
  await button("Projects").click();
  await page.locator(".project-home-editors button", { hasText: "Plugins" }).click();
  await page.locator(".plugins-install input").setInputFiles(pluginFile);
  await page.getByText("Needs Handy Tools 1.1 or later.").waitFor();
  await shot("plugin-install");
  await button("Install anyway").click();
  await page.locator(".plugins-row", { hasText: "Fancy Bag" }).waitFor();
  await page.goBack();

  await button("Help").click();
  await page.getByRole("searchbox", { name: "Search the manual" }).fill("stamp");
  await page.locator(".help-list button", { hasText: "Paint a map" }).click();
  await page.getByRole("heading", { level: 1, name: "Paint a map, and save a house as a stamp" }).waitFor();
  await shot("help");
  await page.goBack();
  await page.goBack();
  await page.locator(".help").waitFor({ state: "detached" });

  await button("World").click();
  await page.getByRole("dialog", { name: "World view" }).waitFor();
  await shot("world");
  await page.goBack();

  await button("Save points").click();
  await page.locator(".save-points-row", { hasText: "Before the sign" }).click();
  await page.locator(".save-points-open dd").first().waitFor();
  await shot("save-points");
  page.once("dialog", (dialog) => void dialog.accept());
  await button("Go back to this").click();
  await page.getByText("Went back to").waitFor({ timeout: 20_000 });

  // The person's own art: an icon by itself, then a whole new Pokémon from one picture.
  const picture = await page.screenshot();
  await page.locator(".project-home-editors button", { hasText: "Art and sound" }).click();
  await page.locator(".assets-folders button", { hasText: "Item icons" }).click();
  await page.locator(".assets input[type=file]").first().setInputFiles({ name: "MOONGEM.png", mimeType: "image/png", buffer: picture });
  await page.getByText("1 file added.").waitFor();
  await page.locator(".assets input[type=file]").first().setInputFiles({ name: "FAKE.png", mimeType: "image/png", buffer: Buffer.from("not a picture") });
  await page.getByText("damaged, or is really another kind").waitFor();
  await shot("art");
  await page.goBack();
  await page.goBack();
  await page.locator(".project-home-editors button", { hasText: "Game data" }).click();
  await button("Browse PBS records").click();
  await button("+ New Pokémon").click();
  await page.locator(".new-pokemon input[type=text]").first().fill("Glideon");
  await page.getByLabel("Choose the front picture").setInputFiles({ name: "glideon.png", mimeType: "image/png", buffer: picture });
  await page.locator(".event-maker-choice").first().click();
  await page.locator(".search-sheet-list button", { hasText: "Test" }).click();
  await shot("new-pokemon");
  await button("Add to the game").click();
  await page.locator(".new-pokemon").waitFor({ state: "detached", timeout: 30_000 });
  await page.locator(".pbs-pokemon-sprite-header", { hasText: "GLIDEON" }).waitFor();
  // Then somebody to battle with it, of a kind of their own.
  await page.getByLabel("PBS category").selectOption("trainers");
  await button("+ New trainer").click();
  const trainer = page.getByRole("dialog", { name: "New trainer" });
  await trainer.getByRole("textbox", { name: "Name", exact: true }).fill("Bea");
  await trainer.getByRole("button", { name: "New kind" }).click();
  await trainer.getByPlaceholder("Beekeeper").fill("Moth Keeper");
  await trainer.getByLabel("Choose the picture in battle").setInputFiles({ name: "bea.png", mimeType: "image/png", buffer: picture });
  await trainer.getByRole("button", { name: "Add Pokémon" }).click();
  await page.locator(".search-sheet-list button", { hasText: "Glideon" }).click();
  await trainer.getByLabel("Level bar").fill("24");
  await shot("new-trainer");
  await button("Add to the game").click();
  await trainer.waitFor({ state: "detached", timeout: 30_000 });
  await page.getByText("MOTHKEEPER — Bea").waitFor();
  await button("Close PBS editor").click();

  // Drawn on in the workshop. Its shiny follows, and unfinished work outlives the app being closed.
  await button("Sprites").last().click();
  const workshop = page.getByRole("dialog", { name: "Sprite workshop" });
  const drawing = workshop.getByRole("application", { name: "Drawing" });
  const mix = async (colour) => {
    await workshop.getByRole("button", { name: /^Colours, now/ }).click();
    await page.getByRole("textbox", { name: "Code" }).fill(colour);
    await page.keyboard.press("Escape");
  };
  await workshop.getByRole("button", { name: /^Pokémon, front/ }).click();
  await workshop.getByRole("button", { name: "GLIDEON", exact: true }).click();
  await workshop.getByRole("slider", { name: "Brush size" }).fill("8");
  await mix("#12ab34");
  await drawing.click();
  await workshop.getByText("Not saved").waitFor();
  await shot("workshop");
  await workshop.getByRole("button", { name: "Save", exact: true }).click();
  await workshop.getByText("Saved into the game, with its shiny.").waitFor();
  await mix("#ab1234");
  await drawing.click();
  await workshop.getByRole("button", { name: "Leave this picture" }).click();
  await button("Finish it later").click();
  await button("Back to all pictures").click();
  await workshop.locator(".workshop-recent button", { hasText: "Not saved" }).waitFor();
  await button("Close the sprite workshop").click();
  await workshop.waitFor({ state: "detached" });

  // A copy that plays from a chosen tile. The project must not learn of it, which the export below shows.
  await page.locator(".project-home-real").click();
  await button("A place I choose").click();
  await button("Use").click();
  await button("3").click();
  await shot("play");
  const [copy] = await Promise.all([page.waitForEvent("download"), button("Save a test copy").click()]);
  const played = join(temporary, "test-copy.zip");
  await copy.saveAs(played);
  const start = execFileSync("python3", ["-I", "-c", "import sys,zipfile;z=zipfile.ZipFile(sys.argv[1]);n=z.namelist();assert len(n)==len(set(n)),n;print(z.read([x for x in n if x.endswith('Playtest/start.txt')][0]).decode())", played], { encoding: "utf8" });
  assert.equal(start.trim(), "start 1 0 0 2\nbadges 3");
  execFileSync("python3", ["-I", "-c", "import sys,zipfile;z=zipfile.ZipFile(sys.argv[1]);n=z.namelist();[next(x for x in n if x.endswith(e)) for e in ('Pokemon/Front/GLIDEON.png','Pokemon/Back shiny/GLIDEON.png','Pokemon/Icons/GLIDEON.png','Items/MOONGEM.png','Trainers/MOTHKEEPER.png')];assert b'[MOTHKEEPER,Bea]' in z.read(next(x for x in n if x.endswith('PBS/trainers.txt')));assert b'[GLIDEON]' in z.read(next(x for x in n if x.endswith('PBS/pokemon.txt')))", played]);
  // The colour that was drawn is in both, and the unfinished one in neither.
  execFileSync("python3", ["-I", "-c", `import sys,zipfile,zlib,struct
z=zipfile.ZipFile(sys.argv[1])
def rows(end):
    d=z.read(next(x for x in z.namelist() if x.endswith(end)));at=8;idat=b''
    while at<len(d):
        n=struct.unpack('>I',d[at:at+4])[0];kind=d[at+4:at+8];body=d[at+8:at+8+n];at+=12+n
        if kind==b'IHDR':w,h,depth,colour=struct.unpack('>IIBB',body[:10])
        if kind==b'IDAT':idat+=body
    assert (depth,colour)==(8,6);raw=zlib.decompress(idat);out=[];before=bytearray(w*4)
    for y in range(h):
        f=raw[y*(w*4+1)];line=bytearray(raw[y*(w*4+1)+1:(y+1)*(w*4+1)])
        for i in range(len(line)):
            a=line[i-4] if i>3 else 0;b=before[i];c=before[i-4] if i>3 else 0;p=a+b-c
            line[i]=(line[i]+[0,a,b,(a+b)//2,a if abs(p-a)<=abs(p-b) and abs(p-a)<=abs(p-c) else b if abs(p-b)<=abs(p-c) else c][f])&255
        out.append(bytes(line));before=line
    return {row[i:i+4] for row in out for i in range(0,len(row),4)}
for end in ('Pokemon/Front/GLIDEON.png','Pokemon/Front shiny/GLIDEON.png'):
    found=rows(end);assert bytes([0x12,0xab,0x34,255]) in found,end;assert bytes([0xab,0x12,0x34,255]) not in found,end`, played]);
  await page.goBack();

  const [download] = await Promise.all([page.waitForEvent("download"), button("Export project ZIP").click()]);
  const exported = join(temporary, "export.zip");
  await download.saveAs(exported);
  const difference = JSON.parse(execFileSync("python3", ["-I", "-c", compare, zip, exported], { encoding: "utf8" }));
  assert.deepEqual(difference, {
    changed: ["Data/Map001.rxdata", "PBS/pokemon.txt"], missing: [],
    added: [...["Back shiny", "Back", "Front shiny", "Front", "Icons"].map((folder) => `Graphics/Pokemon/${folder}/GLIDEON.png`), "Graphics/Items/MOONGEM.png", "Graphics/Trainers/MOTHKEEPER.png", "PBS/pokemon_metrics.txt", "PBS/trainer_types.txt", "PBS/trainers.txt"].sort(),
  },
    "Only the painted map may differ in the exported ZIP");

  // One tab at a time may change the stored project.
  const second = await context.newPage();
  await second.goto(url);
  await second.getByRole("button", { name: "Try again" }).waitFor({ timeout: 20_000 });
  await second.close();

  await context.setOffline(true);
  await page.reload();
  await page.locator(".stored-project-open").first().click();
  await page.getByText("Game data").first().waitFor({ timeout: 30_000 });
  await shot("offline");
  await button("Sprites").last().click();
  await workshop.locator(".workshop-recent button", { hasText: "Not saved" }).click();
  await workshop.getByRole("button", { name: "Draw with #ab1234" }).waitFor();
  assert.deepEqual(errors, [], "The web app must not raise uncaught errors");
  console.log(JSON.stringify({ status: "web app import, paint, save, walk test, game text, recipe, stamp, plugin, ready-made event, world view, save point, art, new Pokémon, new trainer, sprite workshop, test copy, export, second tab and offline reopen passed", difference }));
} finally {
  await context?.close();
  server.kill();
  rmSync(temporary, { recursive: true, force: true });
}
