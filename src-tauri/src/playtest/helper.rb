# Essentials Studio puts this in the test copy of a game, and only there.
# It can start the game at a chosen place, and it notes down errors so that the
# editor can show them. Works with Essentials v19 and later.
module StudioPlaytest
  START  = "Playtest/start.txt"
  ERRORS = "Playtest/errors.txt"
  SAVE   = "Playtest/save.rxdata"

  module_function

  # Each line is a word and what goes with it, such as "party PIKACHU 20".
  def plan
    @plan ||= File.exist?(START) ? File.readlines(START).map { |line| line.split } : []
  end

  def all(what)
    plan.select { |line| line[0] == what }.map { |line| line[1..-1] }
  end

  def starts_here?
    !all("start").empty?
  end

  def player
    return $player || $Trainer
  end

  def begin_game
    map_id, x, y, facing = all("start")[0].map { |number| number.to_i }
    usual = [$data_system.start_map_id, $data_system.start_x, $data_system.start_y]
    begin
      $data_system.start_map_id, $data_system.start_x, $data_system.start_y = map_id, x, y
      Game.start_new
    ensure
      $data_system.start_map_id, $data_system.start_x, $data_system.start_y = usual
    end
    pbTrainerName("Tester")
    # The rest of the new game's introduction is not going to happen.
    $game_temp.begun_new_game = false if $game_temp.respond_to?(:begun_new_game=)
    $PokemonTemp.begunNewGame = false if $PokemonTemp.respond_to?(:begunNewGame=)
    $game_player.refresh
    case facing
    when 4 then $game_player.turn_left
    when 6 then $game_player.turn_right
    when 8 then $game_player.turn_up
    else        $game_player.turn_down
    end
    player.has_pokedex = true if player.respond_to?(:has_pokedex=)
    player.has_running_shoes = true if player.respond_to?(:has_running_shoes=)
    all("party").each { |species, level| pbAddPokemonSilent(species.to_sym, level.to_i) }
    all("item").each do |item, quantity|
      if $bag.respond_to?(:add)
        $bag.add(item.to_sym, quantity.to_i)
      else
        $PokemonBag.pbStoreItem(item.to_sym, quantity.to_i)
      end
    end
    all("badges").each { |many| many[0].to_i.times { |i| player.badges[i] = true } }
    all("switch").each { |id| $game_switches[id[0].to_i] = true }
    $game_map.need_refresh = true
  end

  def note_error(error)
    map_id = $game_map ? $game_map.map_id : 0
    x = $game_player ? $game_player.x : 0
    y = $game_player ? $game_player.y : 0
    message = pbGetExceptionMessage(error).to_s
    trace = error.backtrace ? error.backtrace[0, 8] : []
    File.open(ERRORS, "ab") do |file|
      file.write("=== #{Time.now.to_i} #{map_id} #{x} #{y} #{error.class}\n")
      file.write(message.gsub("\r", "") + "\n--- \n" + trace.join("\n") + "\n")
    end
  rescue StandardError
    # Noting an error must never cause another.
  end

  class Start
    def main
      StudioPlaytest.begin_game
    end
  end
end

alias studio_playtest_print_exception pbPrintException
def pbPrintException(error)
  StudioPlaytest.note_error(error)
  studio_playtest_print_exception(error)
end

if StudioPlaytest.starts_here?
  def pbCallTitle
    return StudioPlaytest::Start.new
  end

  # A game that starts in the middle has no business among the real saves.
  module SaveData
    class << self
      alias studio_playtest_save_to_file save_to_file
      def save_to_file(_path)
        studio_playtest_save_to_file(StudioPlaytest::SAVE)
      end
    end
  end
end
