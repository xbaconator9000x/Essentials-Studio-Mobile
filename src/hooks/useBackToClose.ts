import { useEffect, useRef } from "react";

/**
 * Close the top sheet on Escape or Android back. The app turns back into an
 * Escape on the window, so this listens first and stops the screen underneath
 * from closing as well.
 */
export function useBackToClose(onClose: () => void): void {
  const closeRef = useRef(onClose);
  useEffect(() => { closeRef.current = onClose; }, [onClose]);
  useEffect(() => {
    const handleKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      event.stopImmediatePropagation();
      closeRef.current();
    };
    window.addEventListener("keydown", handleKey, true);
    return () => window.removeEventListener("keydown", handleKey, true);
  }, []);
}
