// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { ErrorBoundary } from "../src/components/shared/ErrorBoundary";

afterEach(cleanup);

it("contains a broken screen and leaves the rest of the app running", () => {
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  const onClose = vi.fn();
  const Broken = () => { throw new Error("bad command"); };
  render(<><p>Map with unsaved paint</p><ErrorBoundary name="The event editor" onClose={onClose}><Broken /></ErrorBoundary></>);
  expect(screen.getByText("Map with unsaved paint")).toBeTruthy();
  expect(screen.getByText("bad command")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Close this screen" }));
  expect(onClose).toHaveBeenCalledOnce();
  log.mockRestore();
});
