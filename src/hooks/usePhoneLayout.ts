import { useSyncExternalStore } from "react";

const PHONE_LAYOUT_QUERY = "(max-width: 900px)";
const phoneQuery = () => typeof window.matchMedia === "function" ? window.matchMedia(PHONE_LAYOUT_QUERY) : null;

function subscribe(onChange: () => void): () => void {
  const query = phoneQuery();
  query?.addEventListener("change", onChange);
  return () => query?.removeEventListener("change", onChange);
}

/** True while the app shows its phone layout. */
export function usePhoneLayout(): boolean {
  return useSyncExternalStore(subscribe, () => phoneQuery()?.matches ?? false);
}
