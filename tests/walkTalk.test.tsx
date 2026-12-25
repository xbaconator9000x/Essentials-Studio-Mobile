// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { WalkPad } from "../src/components/WalkTest/WalkPad";
import { WalkTalk } from "../src/components/WalkTest/WalkTalk";

afterEach(cleanup);

it("shows which choice the pad is on, and offers Cancel only when the event does", () => {
  const answer = vi.fn();
  const view = render(<WalkTalk projectPath="p" ui={{ kind: "choice", text: "Heal?", options: ["Yes", "No"], cancel: 2 }} picked={1} onAnswer={answer} />);
  expect(screen.getByText("No").className).toBe("is-picked");
  fireEvent.click(screen.getByText("Cancel"));
  expect(answer).toHaveBeenCalledWith(2);
  view.rerender(<WalkTalk projectPath="p" ui={{ kind: "choice", text: "Heal?", options: ["Yes", "No"], cancel: 1 }} picked={0} onAnswer={answer} />);
  expect(screen.queryByText("Cancel")).toBeNull();
});

it("keeps a typed number inside the digits the event allows", () => {
  const answer = vi.fn();
  render(<WalkTalk projectPath="p" ui={{ kind: "number", text: "How many?", digits: 2, value: 0 }} picked={0} onAnswer={answer} />);
  fireEvent.change(screen.getByRole("spinbutton"), { target: { value: "500" } });
  fireEvent.click(screen.getByText("OK"));
  expect(answer).toHaveBeenCalledWith(99);
});

it("lets go of Run when the finger is taken away", () => {
  const run = vi.fn();
  HTMLElement.prototype.setPointerCapture = vi.fn();
  render(<WalkPad onDirection={vi.fn()} onRun={run} onAct={vi.fn()} />);
  const button = screen.getByRole("button", { name: "Hold to run" });
  fireEvent.pointerDown(button); fireEvent.pointerCancel(button);
  expect(run.mock.calls).toEqual([[true], [false]]);
});
