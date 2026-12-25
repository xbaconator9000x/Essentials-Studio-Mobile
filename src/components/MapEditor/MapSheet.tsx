import type { ReactNode } from "react";
import { usePhoneLayout } from "../../hooks/usePhoneLayout";

/** Puts a map panel at the bottom of a phone, in thumb reach. Larger screens float it over the map. */
export function MapSheet({ onClose, light = false, children }: {
  onClose: () => void;
  /** Leave the map clear and usable, for a panel that moves it. */
  light?: boolean;
  children: ReactNode;
}) {
  const phone = usePhoneLayout();
  if (!phone) return <>{children}</>;
  return (
    <div className={`map-sheet${light ? " map-sheet--light" : ""}`}
      onClick={(event) => { if (event.target === event.currentTarget) onClose(); }}>{children}</div>
  );
}
