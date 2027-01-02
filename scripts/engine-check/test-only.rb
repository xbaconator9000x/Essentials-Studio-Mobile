# Loaded into the game for a check, and never part of a project or an export.
# Stands in for pictures and sounds the test project does not have, and runs what the check puts in ask.rb.
class Bitmap
  alias __real_initialize initialize
  def initialize(*args)
    __real_initialize(*args)
  rescue StandardError
    raise unless args[0].is_a?(String)
    icon = args[0][/icon/i]
    __real_initialize(icon ? 128 : 192, icon ? 64 : 192)
  end
end

class << Audio
  %w[bgm_play bgs_play me_play se_play].each do |name|
    alias_method "__#{name}", name
    define_method(name) { |*args| begin; send("__#{name}", *args); rescue StandardError; nil; end }
  end
end

module Graphics
  class << self
    alias __update update
    def update(*args)
      if File.exist?("ask.rb")
        code = File.read("ask.rb", encoding: "UTF-8")
        File.delete("ask.rb")
        answer = begin
          eval(code, TOPLEVEL_BINDING).inspect
        rescue Exception => e
          "ERR #{e.class} #{e.message} #{e.backtrace[0, 2]}"
        end
        File.write("answer.tmp", answer)
        File.rename("answer.tmp", "answer.txt")
      end
      __update(*args)
    end
  end
end

# Presses the action button by itself while a scene is being played.
module Input
  class << self
    alias __trigger? trigger?
    def trigger?(button)
      ($auto && button == Input::USE && rand(14) == 0) || __trigger?(button)
    end
  end
end
