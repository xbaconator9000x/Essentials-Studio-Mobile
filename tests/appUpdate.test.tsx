// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
vi.mock("../src/services/runtime", () => ({ isWebApp: true, isNativeApp: () => false }));
import { SaveFileSheet } from "../src/components/shared/SaveFileSheet";
import { newerRelease, startWebUpdates, updateState } from "../src/services/appUpdate";
import { giveFile } from "../src/services/giveFile";

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

const release = (tag: string, more = {}) => ({ tag_name: tag, draft: false, assets: [{ name: `a-${tag}.apk`,
  browser_download_url: `https://github.com/xbaconator9000x/Essentials-Studio-Mobile/releases/download/${tag}/a-${tag}.apk` }], ...more });

it("finds the newest release there is an app for", () => {
  const all = [release("v0.4.0"), release("v0.10.0"), release("v0.11.0", { assets: [] }), release("v0.12.0", { draft: true }), release("nightly"),
    release("v9.0.0", { assets: [{ name: "a.apk", browser_download_url: "https://example.com/a.apk" }] })];
  expect(newerRelease(all, "0.3.0")).toMatchObject({ version: "0.10.0", download: expect.stringContaining("v0.10.0.apk") });
  expect(newerRelease(all, "0.10.0")).toBeNull();
  expect(newerRelease([], "0.3.0")).toBeNull();
});

it("asks for a tap on an iPhone, then opens the share sheet", async () => {
  const share = vi.fn(async (_: { files: File[] }) => {}).mockRejectedValueOnce(new DOMException("closed", "AbortError"));
  vi.stubGlobal("navigator", { userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 26_0 like Mac OS X)", canShare: () => true, share });
  render(<SaveFileSheet />);
  const given = giveFile(new Blob(["x"], { type: "application/zip" }), "Opal.zip");
  await screen.findByText("Opal.zip");
  expect(share).not.toHaveBeenCalled();
  fireEvent.click(screen.getByText("Save or send"));
  await waitFor(() => expect(share).toHaveBeenCalledTimes(1));
  // Closed without choosing, so it is still here to try again.
  fireEvent.click(await screen.findByText("Save or send"));
  expect(await given).toBe("requested");
  expect(share.mock.calls[1][0].files[0].name).toBe("Opal.zip");
  await waitFor(() => expect(screen.queryByText("Opal.zip")).toBeNull());
});

it("says what an import left out of the ZIP", async () => {
  const api = await import("../src/services/tauriApi");
  const ask = vi.spyOn(api, "invoke").mockResolvedValueOnce(["Wrapper/Files/Pokemon Outback", 17366]).mockResolvedValueOnce(["Game", 1]).mockResolvedValueOnce(null);
  const { importLeftovers } = await import("../src/services/archiveApi");
  expect(await importLeftovers()).toBe("Imported “Pokemon Outback”. 17,366 files outside that folder in the ZIP were left out.");
  expect(await importLeftovers()).toBe("Imported “Game”. One file outside that folder in the ZIP was left out.");
  expect(await importLeftovers()).toBeNull();
  ask.mockRestore();
});

it("does not take the first copy of the web app for an update, and does take the next", async () => {
  const worker = () => Object.assign(new EventTarget(), { state: "installing" });
  const one = worker(), two = worker();
  const registration = Object.assign(new EventTarget(), { installing: one as unknown, waiting: null as unknown, active: null as unknown });
  const all = { controller: null as unknown, register: async () => registration };
  vi.stubGlobal("navigator", { serviceWorker: all });
  const started = startWebUpdates();
  await Promise.resolve();
  // Safari can show it waiting when the page already has it.
  Object.assign(registration, { installing: null, waiting: one });
  all.controller = one; one.state = "installed";
  await new Promise((done) => setTimeout(done));
  one.dispatchEvent(new Event("statechange"));
  await started;
  expect(updateState().stage).toBe("unknown");
  Object.assign(registration, { installing: two, waiting: null, active: one });
  registration.dispatchEvent(new Event("updatefound"));
  Object.assign(registration, { installing: null, waiting: two }); two.state = "installed";
  two.dispatchEvent(new Event("statechange"));
  await waitFor(() => expect(updateState().stage).toBe("ready"));
});
