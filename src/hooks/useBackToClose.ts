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
    return pushBackHandler(() => closeRef.current());
  }, [active]);
}
