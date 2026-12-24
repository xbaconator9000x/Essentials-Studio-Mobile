type BackHandler = () => void;

const handlers: BackHandler[] = [];

// One shared listener, so that Escape closes the newest layer and nothing under it.
// A real key press travels down from the window, so capturing here comes first.
function handleKey(event: KeyboardEvent) {
  if (event.key !== "Escape" || !handlers.length) return;
  event.preventDefault();
  event.stopImmediatePropagation();
  runBackHandler();
}

/** Take over Android back and Escape until the returned function is called. */
export function pushBackHandler(handler: BackHandler): () => void {
  if (!handlers.length && typeof window !== "undefined") window.addEventListener("keydown", handleKey, true);
  handlers.push(handler);
  return () => {
    const index = handlers.lastIndexOf(handler);
    if (index !== -1) handlers.splice(index, 1);
    if (!handlers.length && typeof window !== "undefined") window.removeEventListener("keydown", handleKey, true);
  };
}

/** Run the newest handler. False means nothing on top wanted the back press. */
export function runBackHandler(): boolean {
  const handler = handlers.at(-1);
  handler?.();
  return handler !== undefined;
}

export const hasBackHandler = () => handlers.length > 0;
