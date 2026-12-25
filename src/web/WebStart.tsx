import { useCallback, useEffect, useState, type ReactNode } from "react";
import { startWebEngine } from "./client";
import type { WebStorage } from "./protocol";
import "./WebStart.css";

type State = { stage: "starting" } | { stage: "failed"; message: string } | { stage: "ready"; storage: WebStorage };

/** Waits for the web app's engine, then shows the editor. */
export function WebStart({ children }: { children: ReactNode }) {
  const [state, setState] = useState<State>({ stage: "starting" });
  const [warned, setWarned] = useState(false);

  const start = useCallback(() => {
    startWebEngine().then(
      (storage) => setState({ stage: "ready", storage }),
      (error: unknown) => setState({ stage: "failed", message: error instanceof Error ? error.message : String(error) }),
    );
  }, []);
  useEffect(start, [start]);

  if (state.stage === "ready") {
    return (
      <>
        {children}
        {state.storage === "temporary" && !warned && (
          <div className="web-start-warning" role="alert">
            <span>This browser window can't keep files. Export a ZIP before you close it, or your work will be lost.</span>
            <button type="button" onClick={() => setWarned(true)}>OK</button>
          </div>
        )}
      </>
    );
  }
  const busy = state.stage === "failed" && state.message === "busy";
  return (
    <main className="web-start">
      <h1>Essentials Studio</h1>
      {state.stage === "starting" ? <p role="status">Starting…</p> : (
        <>
          <p role="alert">{busy
            ? "Essentials Studio is already open in another tab. Close that tab, then try again."
            : `The editor could not start. ${state.message}`}</p>
          <button type="button" onClick={() => { setState({ stage: "starting" }); start(); }}>Try again</button>
        </>
      )}
    </main>
  );
}
