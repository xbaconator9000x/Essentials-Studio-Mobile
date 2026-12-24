type BackHandler = () => void;

const handlers: BackHandler[] = [];

/** Take over the Android back button until the returned function is called. */
export function pushBackHandler(handler: BackHandler): () => void {
  handlers.push(handler);
  return () => {
    const index = handlers.lastIndexOf(handler);
    if (index !== -1) handlers.splice(index, 1);
  };
}

/** Run the newest handler. False means nothing on top wanted the back press. */
export function runBackHandler(): boolean {
  const handler = handlers.at(-1);
  handler?.();
  return handler !== undefined;
}
