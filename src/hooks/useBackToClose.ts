import { useEffect, useRef } from "react";
import { pushBackHandler } from "../services/backStack";

/**
 * Close the top sheet on Android back or Escape, before the screen underneath
 * gets a chance to close as well.
 * Pass `active` false to let the screen underneath handle back as usual.
 */
export function useBackToClose(onClose: () => void, active = true): void {
  const closeRef = useRef(onClose);
  useEffect(() => { closeRef.current = onClose; }, [onClose]);
  useEffect(() => {
    if (!active) return;
    const release = pushBackHandler(() => closeRef.current());
    // A real key press travels down from the window, so capturing comes first.
    const handleKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      event.stopImmediatePropagation();
      closeRef.current();
    };
    window.addEventListener("keydown", handleKey, true);
    return () => {
      release();
      window.removeEventListener("keydown", handleKey, true);
    };
  }, [active]);
}
