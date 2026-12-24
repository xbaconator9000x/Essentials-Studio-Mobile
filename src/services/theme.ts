export type ThemeChoice = "system" | "light" | "dark";

const THEME_KEY = "essentials-studio:theme";
const DARK_QUERY = "(prefers-color-scheme: dark)";
let listening = false;

export function readTheme(): ThemeChoice {
  try {
    const stored = window.localStorage.getItem(THEME_KEY);
    return stored === "light" || stored === "dark" ? stored : "system";
  } catch {
    return "system";
  }
}

/** Put the saved theme on the page, and keep up with the phone's own setting while it is in charge. */
export function applyTheme(choice: ThemeChoice = readTheme()): void {
  const system = typeof window.matchMedia === "function" ? window.matchMedia(DARK_QUERY) : null;
  const dark = choice === "dark" || (choice === "system" && Boolean(system?.matches));
  document.documentElement.dataset.theme = dark ? "dark" : "light";
  if (system && !listening) {
    listening = true;
    system.addEventListener("change", () => applyTheme());
  }
}

export function saveTheme(choice: ThemeChoice): void {
  try {
    window.localStorage.setItem(THEME_KEY, choice);
  } catch {
    // It still applies until the app closes.
  }
  applyTheme(choice);
}

export function isDarkTheme(): boolean {
  return typeof document !== "undefined" && document.documentElement.dataset.theme === "dark";
}

/** A theme colour for drawing on a canvas, which cannot read CSS variables. */
export function themeColor(name: string): string {
  return getComputedStyle(document.documentElement).getPropertyValue(`--color-${name}`).trim() || "#8c8fa1";
}
