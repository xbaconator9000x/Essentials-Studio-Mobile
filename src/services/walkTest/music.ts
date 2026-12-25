/** Plays a walk test's music and sounds through the page. */
export type SoundKind = "bgm" | "bgs" | "me" | "se";
export interface Sound { name: string; volume: number; pitch: number }

type Read = (kind: SoundKind, name: string) => Promise<{ file: string; data: string }>;

const UNPLAYABLE = /\.(midi?|wma)$/i;

export class WalkMusic {
  private readonly tracks = new Map<"bgm" | "bgs" | "me", { name: string; volume: number; audio: HTMLAudioElement | null }>();
  private readonly clips = new Map<string, Promise<string>>();
  private readonly shots = new Set<HTMLAudioElement>();
  private readonly read: Read;
  private readonly onSilent: (message: string) => void;
  private on: boolean;
  private away = false;
  private closed = false;

  constructor(read: Read, on: boolean, onSilent: (message: string) => void) {
    this.read = read;
    this.on = on;
    this.onSilent = onSilent;
  }

  private clip(kind: SoundKind, name: string): Promise<string> {
    const key = `${kind}/${name}`;
    let clip = this.clips.get(key);
    if (!clip) {
      clip = this.read(kind, name).then(async ({ file, data }) => {
        if (UNPLAYABLE.test(file)) throw new Error(`${file} is a kind of music that only the game can play.`);
        return URL.createObjectURL(await (await fetch(data)).blob());
      });
      this.clips.set(key, clip);
    }
    return clip;
  }

  /** Play a sound, or stop that kind with null. Music already playing carries on. */
  async play(kind: SoundKind, sound: Sound | null): Promise<void> {
    if (this.closed) return;
    if (kind === "se") {
      if (!sound?.name || !this.on || this.away) return;
      const audio = await this.make(kind, sound);
      if (!audio) return;
      this.shots.add(audio);
      audio.onended = () => this.shots.delete(audio);
      void audio.play().catch(() => this.shots.delete(audio));
      return;
    }
    const before = this.tracks.get(kind);
    if (sound?.name && before?.name === sound.name && kind !== "me") {
      before.volume = sound.volume;
      if (before.audio) before.audio.volume = Math.min(1, sound.volume / 100);
      return;
    }
    before?.audio?.pause();
    this.tracks.delete(kind);
    if (!sound?.name) { this.refresh(); return; }
    const track = { name: sound.name, volume: sound.volume, audio: null as HTMLAudioElement | null };
    this.tracks.set(kind, track);
    const audio = await this.make(kind, sound);
    // Something else may have been asked for while this was read.
    if (this.tracks.get(kind) !== track) return;
    if (!audio) { this.tracks.delete(kind); return; }
    track.audio = audio;
    audio.loop = kind !== "me";
    if (kind === "me") audio.onended = () => { if (this.tracks.get("me") === track) this.tracks.delete("me"); this.refresh(); };
    this.refresh();
  }

  private async make(kind: SoundKind, sound: Sound): Promise<HTMLAudioElement | null> {
    try {
      const audio = new Audio(await this.clip(kind, sound.name));
      if (this.closed) return null;
      audio.volume = Math.min(1, Math.max(0, sound.volume / 100));
      audio.preservesPitch = false;
      audio.playbackRate = Math.min(4, Math.max(0.25, sound.pitch / 100));
      return audio;
    } catch (cause) {
      if (!this.closed) this.onSilent(`Could not play “${sound.name}”: ${cause instanceof Error ? cause.message : String(cause)}`);
      return null;
    }
  }

  /** Fade a kind out over some seconds. */
  fade(kind: "bgm" | "bgs", seconds: number) {
    const track = this.tracks.get(kind);
    this.tracks.delete(kind);
    const audio = track?.audio;
    if (!audio) return;
    const from = audio.volume, steps = Math.max(1, Math.round(seconds * 20));
    let step = 0;
    const timer = setInterval(() => {
      step++;
      audio.volume = Math.max(0, from * (1 - step / steps));
      if (step >= steps) { clearInterval(timer); audio.pause(); }
    }, 50);
  }

  playing(kind: "bgm" | "bgs"): Sound | null {
    const track = this.tracks.get(kind);
    return track ? { name: track.name, volume: track.volume, pitch: (track.audio?.playbackRate ?? 1) * 100 } : null;
  }

  setOn(on: boolean) { this.on = on; this.refresh(); }
  /** The app went to the background, or came back. */
  setAway(away: boolean) { this.away = away; this.refresh(); }

  /** Background music waits while a jingle plays, as in the game. */
  private refresh() {
    const audible = this.on && !this.away && !this.closed;
    const jingle = this.tracks.get("me");
    this.tracks.forEach((track, kind) => {
      if (!track.audio) return;
      if (audible && (kind !== "bgm" || !jingle)) void track.audio.play().catch(() => {});
      else track.audio.pause();
    });
    if (!audible) { this.shots.forEach((audio) => audio.pause()); this.shots.clear(); }
  }

  close() {
    this.closed = true;
    this.refresh();
    this.tracks.clear();
    this.clips.forEach((clip) => { void clip.then((url) => URL.revokeObjectURL(url), () => {}); });
    this.clips.clear();
  }
}
