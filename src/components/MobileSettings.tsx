import { useState } from "react";
import { START_EDITING_PREFERENCE, readBooleanPanelPreference, writeBooleanPanelPreference } from "../services/panelPreferences";
import { readTheme, saveTheme, type ThemeChoice } from "../services/theme";
import { UpdateSettings } from "./shared/AppUpdate";
import { openReport } from "../services/report";
import { isWebApp } from "../services/runtime";
import "./MobileSettings.css";

const THEMES: { choice: ThemeChoice; label: string }[] = [
  { choice: "system", label: isWebApp ? "Same as device" : "Same as phone" },
  { choice: "light", label: "Light" },
  { choice: "dark", label: "Dark" },
];

/** `appCopy` is true when the project was imported from a ZIP rather than opened in place. */
export function MobileSettings({ projectName, appCopy, onHelp }: { projectName: string; appCopy: boolean; onHelp: () => void }) {
  const [theme, setTheme] = useState(readTheme);
  const [reportError, setReportError] = useState<string | null>(null);
  const report = (kind: "bug" | "idea") => { setReportError(null); openReport(kind).catch((cause) => setReportError(String(cause))); };
  const [startEditing, setStartEditing] = useState(() => readBooleanPanelPreference(START_EDITING_PREFERENCE) ?? false);
  return (
    <section className="app-mobile-settings" aria-label="Settings">
      <h2>Theme</h2>
      <div className="settings-choice" role="radiogroup" aria-label="Theme">
        {THEMES.map(({ choice, label }) => (
          <button key={choice} type="button" role="radio" aria-checked={theme === choice}
            onClick={() => { setTheme(choice); saveTheme(choice); }}>{label}</button>
        ))}
      </div>
      <h2>Maps</h2>
      <label className="settings-switch">
        <span>Open projects ready to edit<small>Otherwise maps open view only until you tap Edit</small></span>
        <input type="checkbox" role="switch" aria-label="Open projects ready to edit" checked={startEditing}
          onChange={(event) => {
            setStartEditing(event.target.checked);
            writeBooleanPanelPreference(START_EDITING_PREFERENCE, event.target.checked);
          }} />
      </label>
      {appCopy && <>
        <h2>Your files</h2>
        <p>You are editing a copy of {projectName} kept inside {isWebApp ? "this browser" : "this app"}. Export a ZIP to get your changes out, and keep
          your original ZIP somewhere safe. {isWebApp ? "Clearing this site's data" : "Uninstalling the app"} deletes its copies.</p>
      </>}
      <UpdateSettings />
      <h2>Help</h2>
      <div className="settings-report"><button type="button" onClick={onHelp}>Guides and manual</button></div>
      <h2>Problems and ideas</h2>
      <div className="settings-report">
        <button type="button" onClick={() => report("bug")}>Report a problem</button>
        <button type="button" onClick={() => report("idea")}>Suggest an idea</button>
      </div>
      <p>{reportError ?? "This opens a form on GitHub, where you need a free account. Nothing is sent until you send it there, and everyone can read it."}</p>
      <h2>About</h2>
      <p>Essentials Studio Mobile is an early build. Test exported projects in RPG Maker XP before you rely on them.</p>
    </section>
  );
}
