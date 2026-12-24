/** Sound previews played by the page itself, for Android and the web. */

const UNPLAYABLE = /\.(midi?|wma)$/i;
let current: HTMLAudioElement | null = null;

export function stopPageAudio(): void {
  if (!current) return;
  current.pause();
  URL.revokeObjectURL(current.src);
  current = null;
}

export function isPageAudioPlaying(): boolean {
  return current !== null && !current.paused && !current.ended;
}

/** `sound` is the file's name and its contents as a data URL. */
export async function playPageAudio(sound: { file: string; data: string }, volume: number): Promise<void> {
  stopPageAudio();
  if (UNPLAYABLE.test(sound.file)) {
    throw new Error(`${sound.file} is a ${sound.file.split(".").pop()?.toUpperCase()} file, which can only be previewed in the desktop version. It still works in the game.`);
  }
  const audio = new Audio(URL.createObjectURL(await (await fetch(sound.data)).blob()));
  audio.volume = Math.min(1, Math.max(0, volume));
  current = audio;
  try {
    await audio.play();
  } catch (error) {
    if (current === audio) stopPageAudio();
    if (error instanceof DOMException && error.name === "AbortError") return; // Replaced by another sound.
    throw new Error(`${sound.file} could not be played`);
  }
}
