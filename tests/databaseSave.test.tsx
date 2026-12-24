// @vitest-environment jsdom
import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { useDatabase } from "../src/components/DatabaseEditor/useDatabase";
import { pushBackHandler, runBackHandler } from "../src/services/backStack";

const native = vi.hoisted(() => ({ loadDatabase: vi.fn(), saveDatabase: vi.fn() }));
vi.mock("../src/services/tauriApi", () => native);
afterEach(cleanup);

it("reports a failed save and keeps the edit for another try", async () => {
  native.loadDatabase.mockResolvedValue([null, { id: 1, name: "Fishing", trigger: 0, switch_id: 1, list: [] }]);
  native.saveDatabase.mockRejectedValueOnce(new Error("disk full")).mockResolvedValueOnce(undefined);
  const { result } = renderHook(() => useDatabase("/project", "CommonEvents.rxdata"));
  await waitFor(() => expect(result.current.selected?.name).toBe("Fishing"));
  act(() => result.current.update({ name: "Surfing" }));

  await act(async () => { await expect(result.current.save()).rejects.toThrow("disk full"); });
  expect(result.current).toMatchObject({ dirty: true, error: null, loading: false });
  expect(result.current.selected?.name).toBe("Surfing");

  await act(async () => { await result.current.save(); });
  expect(result.current.dirty).toBe(false);
});

it("gives Android back to the newest open sheet", () => {
  const closed: string[] = [];
  const releaseList = pushBackHandler(() => closed.push("list"));
  const releaseSheet = pushBackHandler(() => closed.push("sheet"));
  expect(runBackHandler()).toBe(true);
  releaseSheet();
  runBackHandler();
  releaseList();
  expect(runBackHandler()).toBe(false);
  expect(closed).toEqual(["sheet", "list"]);
});

it("closes only the newest layer on Escape", () => {
  const closed: string[] = [];
  const releaseList = pushBackHandler(() => closed.push("list"));
  const releaseSheet = pushBackHandler(() => { closed.push("sheet"); releaseSheet(); });
  const behind = vi.fn();
  window.addEventListener("keydown", behind);
  const press = () => document.body.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
  press();
  expect(closed).toEqual(["sheet"]);
  press();
  expect(closed).toEqual(["sheet", "list"]);
  expect(behind).not.toHaveBeenCalled();
  releaseList();
  press();
  expect(behind).toHaveBeenCalledTimes(1);
  window.removeEventListener("keydown", behind);
});
