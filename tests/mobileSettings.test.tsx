// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { MobileSettings } from "../src/components/MobileSettings";
import { START_EDITING_PREFERENCE, readBooleanPanelPreference } from "../src/services/panelPreferences";
import { applyTheme, readTheme } from "../src/services/theme";

afterEach(() => { cleanup(); window.localStorage.clear(); vi.unstubAllGlobals(); });

describe("phone settings", () => {
  it("changes the theme straight away and remembers it", () => {
    render(<MobileSettings projectName="Opal" appCopy />);
    fireEvent.click(screen.getByRole("radio", { name: "Dark" }));
    expect(document.documentElement.dataset.theme).toBe("dark");
    expect(readTheme()).toBe("dark");
    expect(screen.getByRole("radio", { name: "Dark" }).getAttribute("aria-checked")).toBe("true");
  });

  it("follows the phone until a theme is chosen", () => {
    vi.stubGlobal("matchMedia", () => ({ matches: true, addEventListener: vi.fn() }));
    applyTheme();
    expect(document.documentElement.dataset.theme).toBe("dark");
    applyTheme("light");
    expect(document.documentElement.dataset.theme).toBe("light");
  });

  it("remembers whether projects open ready to edit", () => {
    render(<MobileSettings projectName="Opal" appCopy={false} />);
    fireEvent.click(screen.getByRole("switch", { name: "Open projects ready to edit" }));
    expect(readBooleanPanelPreference(START_EDITING_PREFERENCE)).toBe(true);
    expect(screen.queryByText(/kept inside this app/)).toBeNull();
  });
});
