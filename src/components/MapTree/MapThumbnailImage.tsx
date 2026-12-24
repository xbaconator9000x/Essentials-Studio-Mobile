import { useEffect, useReducer, useRef, useState } from "react";
import type { MapThumbnailStore } from "../../services/mapThumbnails";
import "./MapThumbnailImage.css";

interface Props {
  store: MapThumbnailStore;
  mapId: number;
  className?: string;
}

/** Map preview that is only drawn once it scrolls near the screen. */
export function MapThumbnailImage({ store, mapId, className = "" }: Props) {
  const frameRef = useRef<HTMLSpanElement>(null);
  const [visible, setVisible] = useState(false);
  const [, refresh] = useReducer((count: number) => count + 1, 0);

  useEffect(() => {
    const frame = frameRef.current;
    if (!frame || typeof IntersectionObserver !== "function") return;
    const observer = new IntersectionObserver(
      (entries) => setVisible(entries[entries.length - 1].isIntersecting),
      { rootMargin: "160px 0px" },
    );
    observer.observe(frame);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (visible) return store.request(mapId, refresh);
  }, [visible, store, mapId]);

  const thumbnail = store.get(mapId);
  return (
    <span ref={frameRef} className={`map-thumbnail ${className}`} aria-hidden="true">
      {thumbnail && <img src={thumbnail.src} alt="" draggable={false} />}
    </span>
  );
}
