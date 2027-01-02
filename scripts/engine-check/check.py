#!/usr/bin/env python3
"""Opens what each guide made in the real game and checks that it does what the guide says.

The app's own tests only prove it can read its own files. This is what catches a project the game refuses.

  EXPORT_DIR=/tmp/out node scripts/manual-shots.mjs project.zip
  python3 scripts/engine-check/check.py <game folder> /tmp/out [guide ...]

The game folder is your own copy of Essentials v21.1 that already runs on Linux: an mkxp-z program called
`Game`, with Graphics and Fonts beside it. None of that belongs in this repository. Needs Xvfb.
"""
import json, os, re, shutil, subprocess, sys, tempfile, time, zipfile
from pathlib import Path

HERE = Path(__file__).resolve().parent
HELPER = HERE.parents[1] / "src-tauri/src/playtest/helper.rb"
DISPLAY = ":78"
# Only what this script started is ever stopped.
READY = "$scene.is_a?(Scene_Map) && $player && $player.party.length > 0"
SETUP = r'''
Object.send(:public, *Object.private_instance_methods(false).grep(/^pb/))
$heard = []; alias __shown pbMessageDisplay
def pbMessageDisplay(window, text, *args, **more, &block); $heard << text.to_s; __shown(window, text, *args, **more, &block); end
$PokemonSystem.battlescene = 1; $PokemonSystem.textspeed = 3
$player.party.each { |one| one.moves[0] = Pokemon::Move.new(:AURASPHERE) }
def named(name); $game_map.events.values.select { |e| e.name.start_with?(name) }.sort_by { |e| [e.x, e.y] }; end
def heard(text); $heard.join(" ").gsub(/<[^>]*>|[[:cntrl:]]/, " ").squeeze(" ").include?(text); end
def at(x, y); $game_map.events.values.find { |e| e.x == x && e.y == y }; end
def go(map, x, y)
  $game_temp.player_transferring = true; $game_temp.player_new_map_id = map; $game_temp.player_new_x = x
  $game_temp.player_new_y = y; $game_temp.player_new_direction = 2; $scene.transfer_player; true
end
def map_called(name); pbLoadMapInfos.find { |_, info| info.name == name }&.first; end
def variable(name); $data_system.variables.index { |one| one.to_s.include?(name) }; end
def switch(name); $game_switches[$data_system.switches.index { |one| one.to_s.include?(name) }]; end
true'''


class Game:
    def __init__(self, base, export):
        self.folder = Path(tempfile.mkdtemp(prefix="engine-check-"))
        zipfile.ZipFile(export).extractall(self.folder)
        self.path = next(self.folder.rglob("Game.ini")).parent
        for name in ("Graphics", "Fonts"):
            for source in (base / name).rglob("*"):
                target = self.path / source.relative_to(base)
                if source.is_file() and not target.exists():
                    target.parent.mkdir(parents=True, exist_ok=True)
                    shutil.copy(source, target)
        shutil.copy(base / "Game", self.path / "Game")
        # The project keeps its own settings. Only where this computer has Ruby's library comes from the game folder.
        read = lambda one: json.loads(re.sub(r",(\s*[}\]])", r"\1", re.sub(r"^\s*//.*$", "", (one / "mkxp.json").read_text("utf-8-sig"), flags=re.M)))
        config = read(self.path) if (self.path / "mkxp.json").exists() else {}
        config["rubyLoadpath"] = read(base).get("rubyLoadpath", [])
        config["preloadScript"] = [str(HERE / "test-only.rb")]
        (self.path / "mkxp.json").write_text(json.dumps(config), "utf-8")
        plugin = self.path / "Plugins/Essentials Studio playtest"
        plugin.mkdir(parents=True, exist_ok=True)
        shutil.copy(HELPER, plugin)
        (plugin / "meta.txt").write_text("Name = Essentials Studio playtest\nVersion = 1.0\nCredits = Essentials Studio Mobile\n")
        (self.path / "Playtest").mkdir(exist_ok=True)
        (self.path / "Playtest/start.txt").write_text("start 1 9 7 2\nparty MEWTWO 100\n")
        self.errors = self.path / "Playtest/errors.txt"
        self.errors.write_text("")
        env = {**os.environ, "DISPLAY": DISPLAY, "LIBGL_ALWAYS_SOFTWARE": "1", "SDL_AUDIODRIVER": "dummy", "ALSOFT_DRIVERS": "null", "HOME": str(self.folder)}
        self.log = open(self.folder / "log.txt", "w+")
        self.process = subprocess.Popen(["./Game", "debug"], cwd=self.path, env=env, stdout=self.log, stderr=self.log)

    def started(self):
        for _ in range(120):
            if self.process.poll() is not None:
                return False
            if self.ask(READY, 3) == "true":
                return self.ask(SETUP) == "true"
            time.sleep(1)
        return False

    def ask(self, code, seconds=40):
        answer = self.path / "answer.txt"
        answer.unlink(missing_ok=True)
        (self.path / "ask.tmp").write_text(code, "utf-8")
        (self.path / "ask.tmp").rename(self.path / "ask.rb")
        end = time.time() + seconds
        while time.time() < end and self.process.poll() is None:
            if answer.exists():
                return answer.read_text("utf-8")
            time.sleep(0.1)
        return "NO ANSWER"

    def settle(self, seconds=240):
        """Waits for whatever is going on to finish, pressing the action button as needed."""
        end, quiet = time.time() + seconds, 0
        while time.time() < end:
            idle = self.ask("!pbMapInterpreter.running? && $scene.is_a?(Scene_Map) && !$game_player.move_route_forcing && !$game_temp.message_window_showing")
            quiet = quiet + 1 if idle == "true" else 0
            if quiet >= 2:
                self.ask("$auto = false")
                return True
            time.sleep(0.6)
        return False

    def play(self, code):
        """Runs some Ruby that sets something off, then plays it through."""
        answer = self.ask(f"$heard = []; $auto = true; {code}; true")
        time.sleep(0.8)
        return answer == "true" and self.settle()

    def stop(self):
        self.process.terminate()
        try: self.process.wait(10)
        except subprocess.TimeoutExpired: self.process.kill()
        shutil.rmtree(self.folder, ignore_errors=True)


talk = lambda event: ("play", f"{event}.start")
sure = lambda ruby: ("sure", ruby)
route = lambda *steps: list(steps)

# Every guide's project has to start. Ones that leave something to see have it checked as well.
GUIDES = {
    "make-it-yours": route(sure('$data_system.start_x == 5'), sure('GameData::Metadata.get.start_money == 5000'), sure('System.game_title == "Pokemon Lappet"'), sure('System.data_directory.include?("Pokemon Lappet")')),
    "player": route(sure('GameData::PlayerMetadata.get(2).walk_charset == "villager"')),
    "opening": route(sure('$data_system.start_map_id == map_called("Opening")'),
        sure('def pbEnterPlayerName(*a); "Wade"; end; true'), ("play", 'go(map_called("Opening"), 2, 2)'), sure('$player.name == "Wade"'), sure('$game_map.map_id != map_called("Opening")')),
    "new-route": route(sure('go(map_called("Route 2"), 5, 5)'), sure('$game_map.width == 11'), sure('$game_map.passable?(5, 4, 2)'), sure('!$game_map.passable?(0, 5, 2)')),
    "tileset": route(sure('t = $data_tilesets.compact.find { |one| one.tileset_name == "Beach" }; [386, 388, 389].map { |i| t.passages[i] & 15 } == [15, 15, 15] && t.passages[385] & 15 == 0 && t.terrain_tags[386] == 7')),
    "music": route(sure('$data = load_data("Data/Map%03d.rxdata" % map_called("Hollow Cave")) rescue nil; pbLoadMapInfos.keys.any? { |id| m = load_data("Data/Map%03d.rxdata" % id); m.autoplay_bgm && m.bgm.name != "" }')),
    "town-map": route(sure('GameData::TownMap.get(0).point.length > 0')),
    "person": route(talk("at(3, 7)"), sure('$heard.length > 0')),
    "talking": route(talk('named("Villager")[0]'), sure('$heard.length > 0')),
    "switches": route(talk("at(3, 7)"), sure('heard("Have you met the villager yet?")')),
    "guard": route(sure('named("Guard")[0].character_name != ""'), talk('named("Villager")[0]'), sure('named("Guard")[0].character_name == ""')),
    "cutscene": route(("play", "$game_player.moveto(4, 6); $game_player.move_right"), sure('heard("Wait!")'), sure('named("Scene person")[0].character_name == ""'), sure('switch("Saw the scene")'),
        ("play", "$game_player.moveto(4, 6); $game_player.move_right"), sure('$heard.empty?')),
    "counting": route(talk("at(3, 7)"), sure('heard("so far")'), talk("at(3, 8)"), talk("at(4, 8)"), sure('$game_variables[variable("Bluk")] == 2'), talk("at(3, 7)"), sure('heard("so far")'),
        sure('$game_variables[variable("Bluk")] = 4'), talk("at(3, 7)"), sure('heard("plenty")')),
    "reuse": route(talk("at(3, 8)"), sure('heard("The next bus is in ten minutes.")')),
    "town-services": route(sure('go(map_called("Your House"), 3, 4); $player.party[0].hp = 1; true'), talk('named("Nurse")[0]'), sure('$player.party[0].hp > 1'), sure('$PokemonGlobal.pokecenterMapId == map_called("Your House")')),
    "starter": route(talk('named("Starter")[0]'), sure('$player.party.any? { |one| one.species == :BULBASAUR }'), talk('named("Starter")[-1]'), sure('$player.party.none? { |one| one.species == :CHARMANDER }')),
    "special-pokemon": route(sure('$player.party.unshift(Pokemon.new(:PIDGEY, 10)); true'), talk("at(3, 8)"), sure('$player.party.any? { |one| one.species == :EEVEE && one.name == "Biscuit" }')),
    "obstacles": route(sure('go(map_called("Route 1"), 5, 7)'), sure('%w[CutTree SmashRock StrengthBoulder BerryPlant].all? { |one| named(one).length > 0 }')),
    "gym-leader": route(talk('named("Gym Leader")[0]'), sure('$player.badge_count == 1'), sure('$bag.has?(:TM39)'), talk('named("Gym Leader")[0]'), sure('heard("Good luck out there.")')),
    "evolve": route(sure('Pokemon.new(:BULBASAUR, 10).check_evolution_on_use_item(:LEAFSTONE) == :VENUSAUR'), sure('Pokemon.new(:BULBASAUR, 10).moves.any? { |one| one.id == :LEAFAGE }')),
    "make-move": route(sure('m = GameData::Move.get(:MUDBATH); m.power == 65 && m.type == :GROUND && m.special?'), sure('GameData::Item.get(:TM101).is_TM?'),
        sure('Pokemon.new(:SANDSHREW, 20).compatible_with_move?(:MUDBATH)'), sure('!Pokemon.new(:BULBASAUR, 20).compatible_with_move?(:MUDBATH)')),
    "make-item": route(sure('GameData::Item.get(:OLDLETTER).is_key_item?'), talk("at(3, 8)"), sure('heard("waiting for a letter")'), sure('$bag.add(:OLDLETTER)'), talk("at(3, 8)"), sure('!$bag.has?(:OLDLETTER)')),
    "item-effect": route(sure('q = $player.party[0]; q.hp = 1; s = Class.new { def pbDisplay(*a); end; def pbRefresh; end }.new; ItemHandlers.triggerUseOnPokemon(:BIGPOTION, 1, q, s); q.hp == 76'),
        sure('GameData::Item.get(:LUCKYBALL).is_poke_ball?'), sure('GameData::Item.get(:WINDSTONE).is_evolution_stone?')),
    "ability": route(sure('m = { attack_multiplier: 1.0 }; Battle::AbilityEffects.triggerDamageCalcFromUser(:SEALEGS, nil, nil, nil, m, 50, :WATER); m[:attack_multiplier] == 1.5'),
        sure('Battle::AbilityEffects::DamageCalcFromUser[:LASTSTAND] != nil')),
    "new-type": route(sure('Effectiveness.calculate(:DARK, :COSMIC) == 2 * Effectiveness.calculate(:NORMAL, :NORMAL)'), sure('Effectiveness.calculate(:COSMIC, :PSYCHIC) == 2 * Effectiveness.calculate(:NORMAL, :NORMAL)'),
        sure('AnimatedBitmap.new("Graphics/UI/types").bitmap.height / 28 > GameData::Type.get(:COSMIC).icon_position')),
    "mega": route(sure('q = Pokemon.new(:BULBASAUR, 50); q.item = :BULBASAURITE; q.hasMegaForm?')),
    "fonts": route(sure('MessageConfig.pbGetSystemFontName == "Comic Relief"')),
    "add-plugin": route(sure('PluginManager.installed?("Camp Cooking")')),
}


def check(base, export, steps):
    game = Game(base, export)
    try:
        if not game.started():
            game.log.seek(0)
            return ["the game did not start: " + (game.errors.read_text("utf-8", "replace") or game.log.read())[-400:]]
        wrong = []
        for what, ruby in steps:
            if what == "play":
                if not game.play(ruby): wrong.append(f"never finished: {ruby}"); break
            else:
                answer = game.ask(ruby)
                if answer in ("false", "nil", "NO ANSWER") or answer.startswith("ERR"): wrong.append(f"{ruby}  ->  {answer}"[:400])
        said = game.errors.read_text("utf-8", "replace").strip()
        return wrong + ([f"the game reported: {said[:400]}"] if said else [])
    finally:
        game.stop()


def main():
    if len(sys.argv) < 3: sys.exit(__doc__)
    base, exports, wanted = Path(sys.argv[1]).resolve(), Path(sys.argv[2]), sys.argv[3:]
    screen = subprocess.Popen(["Xvfb", DISPLAY, "-screen", "0", "1024x800x24"], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    time.sleep(1)
    failed = 0
    try:
        found = {one.stem: one for one in sorted(exports.glob("*.zip"))}
        for name in wanted or sorted(set(found) | set(GUIDES)):
            wrong = check(base, found[name], GUIDES.get(name, [])) if name in found else ["no project was exported for it"]
            failed += bool(wrong)
            print("FAIL" if wrong else "ok  ", name, "" if GUIDES.get(name) else "(starts)", flush=True)
            for one in wrong: print("      ", one, flush=True)
    finally:
        screen.terminate()
    sys.exit(f"{failed} went wrong" if failed else 0)


if __name__ == "__main__":
    main()
