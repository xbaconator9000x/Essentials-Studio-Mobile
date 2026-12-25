import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { usePhoneLayout } from "../../hooks/usePhoneLayout";
import { AssetSheet } from "../shared/AssetSheet";
import { confirmEditor } from "../../services/editorDialog";
import { clearImageCache, loadCharacterImage } from "../../services/imageLoader";
import {
  importPrivateProjectSprite,
  listAssetFiles,
  savePrivateProjectSprite,
} from "../../services/tauriApi";
import { useEditorRegistration, useProjectSave } from "../../context/ProjectSaveContext";
import {
  fitSpriteViewport,
  fitSpriteRegionViewport,
  rasterizeSpriteLine,
  spritePixelAt,
  zoomSpriteTraceTransform,
  zoomSpriteViewport,
  setSpriteViewportZoom,
  type SpriteTraceTransform,
} from "../../services/spriteEditorGeometry";
import {
  applySpritePixelAction,
  fillSpritePixels,
  fillMatchingSpritePixels,
  paintSpritePixels,
  spriteColorAt,
  SpritePixelHistory,
  copySpriteSelection,
  clearSpriteSelection,
  normalizeSpriteSelection,
  moveSpriteSelection,
  pasteSpriteSelection,
  moveSpritePixels,
  flipSpritePixels,
  rotateSquareSpritePixels,
  extractSpritePalette,
  replaceSpriteColor,
  adjustSpriteBrightness,
  transformSpriteColors,
  shiftSpriteHue,
  simplifySpritePixels,
  type SpritePixelAction,
  type SpriteClipboardImage,
  type SpriteSelection,
  type SpriteTool,
} from "../../services/spriteEditorPixels";
import {
  DEFAULT_SPRITE_TRACE_TRANSFORM,
  readSpriteTraceTransform,
  spriteTracePreferenceKey,
  writeSpriteTraceTransform,
} from "../../services/spriteEditorPreferences";
import { resolveSpriteShortcut } from "../../services/spriteEditorShortcuts";
import { exportSpritePng } from "../../services/spriteExport";
import { getWalkSpriteFrame, getWalkSpriteFrameByDirection, stepWalkSpriteFrame, stepWalkSpritePhase, WALK_FRAME_COUNT, WALK_FRAME_DIRECTIONS } from "../../services/spriteSheetFrames";
import { WalkFramePicker } from "./WalkFramePicker";
import "./SpriteEditor.css";
import "./SpriteEditorPhone.css";

interface Props {
  projectPath: string;
  onClose: () => void;
  onSaved: () => void;
}

interface PointerPoint {
  x: number;
  y: number;
}

const TOOL_PANEL_PREFERENCE = "essentials-studio:sprite-editor:tools-collapsed";
const PALETTE_PREFERENCE = "essentials-studio:sprite-editor:palette-visible";
const PIXEL_GRID_PREFERENCE = "essentials-studio:sprite-editor:pixel-grid-visible";
const MIRROR_HORIZONTAL_PREFERENCE = "essentials-studio:sprite-editor:mirror-horizontal";
const MIRROR_VERTICAL_PREFERENCE = "essentials-studio:sprite-editor:mirror-vertical";
const QUICK_SPRITE_COLORS = [
  "#000000", "#ffffff", "#e64553", "#40a02b", "#1e66f5", "#df8e1d", "#8839ef", "#179299",
];

function readPanelPreference(key: string): boolean | null {
  try {
    if (typeof window === "undefined") return null;
    const stored = window.localStorage.getItem(key);
    return stored === "true" ? true : stored === "false" ? false : null;
  } catch {
    return null;
  }
}

function writePanelPreference(key: string, value: boolean) {
  try {
    if (typeof window === "undefined") return;
    window.localStorage.setItem(key, String(value));
  } catch {
    // Keep the editor usable when persistent storage is unavailable.
  }
}

function importedSpriteCopyName(fileName: string): string {
  const stem = fileName.replace(/\.[^.]*$/, "");
  const safeName = stem.replace(/[^A-Za-z0-9 _-]/g, "_").trim().slice(0, 128);
  return safeName || "ImportedSprite";
}

export function SpriteEditor({ projectPath, onClose, onSaved }: Props) {
  const { updateDirty } = useProjectSave();
  const [names, setNames] = useState<string[]>([]);
  const [spriteSearch, setSpriteSearch] = useState("");
  const phone = usePhoneLayout();
  const [choosingSprite, setChoosingSprite] = useState(false);
  const [listedProjectPath, setListedProjectPath] = useState<string | null>(null);
  const [selectedName, setSelectedName] = useState("");
  const [importedSpriteName, setImportedSpriteName] = useState<string | null>(null);
  const [targetName, setTargetName] = useState("");
  const [projectSpriteReload, setProjectSpriteReload] = useState(0);
  const [saveMode, setSaveMode] = useState<"original" | "copy">("copy");
  const [tool, setTool] = useState<SpriteTool>("brush");
  const [selection, setSelection] = useState<SpriteSelection | null>(null);
  const [moveSelectedPixels, setMoveSelectedPixels] = useState(false);
  const [duplicateSelectedPixels, setDuplicateSelectedPixels] = useState(false);
  const [clipboard, setClipboard] = useState<SpriteClipboardImage | null>(null);
  const [preserveTransparentPaste, setPreserveTransparentPaste] = useState(true);
  const [brushColor, setBrushColor] = useState("#ffffff");
  const [brushSize, setBrushSize] = useState(1);
  const [showPixelGrid, setShowPixelGrid] = useState(() => readPanelPreference(PIXEL_GRID_PREFERENCE) ?? true);
  const [mirrorHorizontal, setMirrorHorizontal] = useState(() => readPanelPreference(MIRROR_HORIZONTAL_PREFERENCE) ?? false);
  const [mirrorVertical, setMirrorVertical] = useState(() => readPanelPreference(MIRROR_VERTICAL_PREFERENCE) ?? false);
  const [spritePalette, setSpritePalette] = useState<string[]>([]);
  const [replaceFrom, setReplaceFrom] = useState("#000000");
  const [replaceTolerance, setReplaceTolerance] = useState(0);
  const [posterizeLevels, setPosterizeLevels] = useState(4);
  const [alphaCutoff, setAlphaCutoff] = useState(128);
  const [exporting, setExporting] = useState(false);
  const [exportStatus, setExportStatus] = useState<string | null>(null);
  const [zoom, setZoom] = useState(4);
  const [offsetX, setOffsetX] = useState(12);
  const [offsetY, setOffsetY] = useState(12);
  const [traceImage, setTraceImage] = useState<HTMLImageElement | null>(null);
  const [traceOpacity, setTraceOpacity] = useState(DEFAULT_SPRITE_TRACE_TRANSFORM.opacity);
  const [traceScale, setTraceScale] = useState(DEFAULT_SPRITE_TRACE_TRANSFORM.scale);
  const [traceOffsetX, setTraceOffsetX] = useState(DEFAULT_SPRITE_TRACE_TRANSFORM.offsetX);
  const [traceOffsetY, setTraceOffsetY] = useState(DEFAULT_SPRITE_TRACE_TRANSFORM.offsetY);
  const [restoredTracePreferenceKey, setRestoredTracePreferenceKey] = useState<string | null>(null);
  const [positionTraceWithTouch, setPositionTraceWithTouch] = useState(false);
  const [imageRevision, setImageRevision] = useState(0);
  const [, setHistoryRevision] = useState(0);
  const [dirty, setDirty] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [mobilePanel, setMobilePanel] = useState<"draw" | "assets" | "transform">("draw");
  const [walkSheetMode, setWalkSheetMode] = useState(false);
  const [walkFrameFocus, setWalkFrameFocus] = useState(false);
  const [walkFramePickerOpen, setWalkFramePickerOpen] = useState(false);
  const walkFramePickerButton = useRef<HTMLButtonElement>(null);
  const [walkFrameIndex, setWalkFrameIndex] = useState(0);
  const [walkPreviewOpen, setWalkPreviewOpen] = useState(false);
  const [walkPreviewPlaying, setWalkPreviewPlaying] = useState(false);
  const walkPreviewRef = useRef<HTMLCanvasElement>(null);
  const [controlsCollapsed, setControlsCollapsed] = useState(
    () => readPanelPreference(TOOL_PANEL_PREFERENCE) ??
      (typeof window.matchMedia === "function" && window.matchMedia("(max-width: 900px)").matches),
  );
  const [paletteVisible, setPaletteVisible] = useState(
    () => readPanelPreference(PALETTE_PREFERENCE) ?? true,
  );
  const filteredNames = useMemo(() => {
    const query = spriteSearch.trim().toLowerCase();
    return query ? names.filter((name) => name.toLowerCase().includes(query)) : names;
  }, [names, spriteSearch]);
  const tracePreferenceKey = spriteTracePreferenceKey(projectPath, selectedName);
  const keepSelectedOption = selectedName && !filteredNames.includes(selectedName);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const imageCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const imageDataRef = useRef<ImageData | null>(null);
  const historyRef = useRef(new SpritePixelHistory());
  const dirtyBeforeStroke = useRef(false);
  const pointerPositions = useRef(new Map<number, PointerPoint>());
  const activePaintPointer = useRef<number | null>(null);
  const pendingTouchPaint = useRef<{ id: number; point: PointerPoint } | null>(null);
  const lastPaintPixel = useRef<PointerPoint | null>(null);
  const activePan = useRef<{ id: number; point: PointerPoint; x: number; y: number } | null>(null);
  const activeTracePan = useRef<{ id: number; point: PointerPoint; x: number; y: number } | null>(null);
  const activeSelection = useRef<{
    id: number;
    start: PointerPoint;
    previous: SpriteSelection | null;
  } | null>(null);
  const pinchStart = useRef<{
    mode: "sprite" | "trace";
    distance: number;
    center: PointerPoint;
    viewport: { zoom: number; offsetX: number; offsetY: number };
    trace: SpriteTraceTransform;
  } | null>(null);
  const traceUrl = useRef<string | null>(null);
  const traceLoadId = useRef(0);
  const spriteImportUrl = useRef<string | null>(null);
  const spriteImportId = useRef(0);
  const fitViewportOnResize = useRef(true);
  const spriteEditRevision = useRef(0);
  const spriteSaveInFlight = useRef<Promise<void> | null>(null);
  // A frame is a viewport/edit constraint, not a second image or save target.
  const focusedFrame = useMemo(() => {
    const source = imageCanvasRef.current;
    return walkFrameFocus && walkSheetMode && source
      ? getWalkSpriteFrame(source.width, source.height, walkFrameIndex) : null;
  }, [walkFrameFocus, walkSheetMode, walkFrameIndex, imageRevision]);
  const editArea = selection ?? focusedFrame;

  useEffect(() => {
    if (typeof window.matchMedia !== "function") return;
    const compactViewport = window.matchMedia("(max-width: 900px)");
    const updateControls = (event: MediaQueryListEvent) => {
      if (readPanelPreference(TOOL_PANEL_PREFERENCE) === null) {
        setControlsCollapsed(event.matches);
      }
    };
    compactViewport.addEventListener("change", updateControls);
    return () => compactViewport.removeEventListener("change", updateControls);
  }, []);

  useEffect(() => {
    // A new project must not inherit an imported image or pending image decode.
    setListedProjectPath(null);
    setNames([]);
    setSpriteSearch("");
    setWalkPreviewOpen(false);
    setWalkPreviewPlaying(false);
    traceLoadId.current += 1;
    if (traceUrl.current) URL.revokeObjectURL(traceUrl.current);
    traceUrl.current = null;
    setTraceImage(null);
    setPositionTraceWithTouch(false);
    spriteImportId.current += 1;
    if (spriteImportUrl.current) {
      URL.revokeObjectURL(spriteImportUrl.current);
      spriteImportUrl.current = null;
    }
    imageCanvasRef.current = null;
    imageDataRef.current = null;
    historyRef.current.clear();
    setImportedSpriteName(null);
    setWalkSheetMode(false);
    setWalkFrameFocus(false);
    setWalkFramePickerOpen(false);
    setWalkFrameIndex(0);
    setDirty(false);
    updateDirty("sprite-editor", false);
    setSelection(null);
    setClipboard(null);
    setError(null);
    setLoading(true);
    let cancelled = false;
    void listAssetFiles(projectPath, "character")
      .then((files) => {
        if (cancelled) return;
        const sorted = files.slice().sort((a, b) => a.localeCompare(b));
        setNames(sorted);
        setListedProjectPath(projectPath);
        // A project switch must never retain a sprite name from another project.
        // Preserve the current choice only if it exists in this project's assets.
        setSelectedName((current) => sorted.includes(current) ? current : (sorted[0] || ""));
        setTargetName((current) => {
          const source = sorted[0] || "";
          return current && sorted.some((name) => current === `${name}_copy`)
            ? current : (source ? `${source}_copy` : "");
        });
        // Still loading otherwise: the chosen sprite opens next. Saying "ready" in
        // between would let a tap or zoom through, only for the sprite to undo it.
        if (!sorted.length) setLoading(false);
      })
      .catch((cause) => {
        if (cancelled) return;
        setSelectedName("");
        setTargetName("");
        setError(`Could not list character graphics: ${cause}`);
        setLoading(false);
      });
    return () => { cancelled = true; };
  }, [projectPath, updateDirty]);

  useEffect(() => {
    // Do not ask the new project for a stale character from the old project
    // while its asset list is still loading (including same-name switches).
    if (!selectedName || listedProjectPath !== projectPath) return;
    let cancelled = false;
    // An import can supersede this in-flight project image without changing selectedName.
    // Never allow its late resolution to overwrite imported pixels or clear their dirty flag.
    const importGeneration = spriteImportId.current;
    setLoading(true);
    void loadCharacterImage(projectPath, selectedName)
      .then((image) => {
        if (cancelled || importGeneration !== spriteImportId.current) return;
        if (!image) throw new Error("The selected character image could not be loaded");
        if (image.width * image.height > 16_777_216) {
          throw new Error("Sprite image exceeds the 16-megapixel edit limit");
        }
        const source = document.createElement("canvas");
        source.width = image.width;
        source.height = image.height;
        const context = source.getContext("2d");
        if (!context) throw new Error("Sprite canvas is unavailable");
        context.imageSmoothingEnabled = false;
        context.drawImage(image, 0, 0);
        imageCanvasRef.current = source;
        imageDataRef.current = context.getImageData(0, 0, source.width, source.height);
        historyRef.current.clear();
        fitViewportOnResize.current = true;
        const bounds = canvasRef.current?.parentElement?.getBoundingClientRect();
        if (bounds?.width && bounds.height) {
          const viewport = fitSpriteViewport(source.width, source.height, bounds.width, bounds.height);
          setZoom(viewport.zoom);
          setOffsetX(viewport.offsetX);
          setOffsetY(viewport.offsetY);
        }
        setDirty(false);
        setImageRevision((value) => value + 1);
      })
      .catch((cause) => {
        if (!cancelled && importGeneration === spriteImportId.current) {
          setError(`Could not open ${selectedName}: ${cause}`);
        }
      })
      .finally(() => {
        if (!cancelled && importGeneration === spriteImportId.current) setLoading(false);
      });
    return () => { cancelled = true; };
  }, [listedProjectPath, projectPath, projectSpriteReload, selectedName, updateDirty]);

  // Preview only the source pixels, not the zoomed canvas or trace overlay.
  // Playback advances within the chosen facing row without changing selection,
  // editing history, or the source pixels. Closing the preview stops its timer.
  useEffect(() => {
    if (!walkSheetMode || !walkPreviewOpen || loading) return;
    const source = imageCanvasRef.current;
    const preview = walkPreviewRef.current;
    if (!source || !preview) return;
    const initial = getWalkSpriteFrame(source.width, source.height, walkFrameIndex);
    const context = preview.getContext("2d");
    if (!initial || !context) return;
    preview.width = initial.width;
    preview.height = initial.height;
    context.imageSmoothingEnabled = false;
    let index = walkFrameIndex;
    const draw = () => {
      const frame = getWalkSpriteFrame(source.width, source.height, index);
      if (!frame) return;
      context.clearRect(0, 0, frame.width, frame.height);
      context.drawImage(source, frame.x, frame.y, frame.width, frame.height,
        0, 0, frame.width, frame.height);
    };
    draw();
    if (!walkPreviewPlaying) return;
    const timer = window.setInterval(() => {
      index = stepWalkSpritePhase(index, 1) ?? index;
      draw();
    }, 160);
    return () => window.clearInterval(timer);
  }, [imageRevision, loading, walkFrameIndex, walkPreviewOpen, walkPreviewPlaying, walkSheetMode]);

  useEffect(() => {
    if (!selectedName || !tracePreferenceKey) return;
    const transform = readSpriteTraceTransform(projectPath, selectedName);
    setTraceOpacity(transform.opacity);
    setTraceScale(transform.scale);
    setTraceOffsetX(transform.offsetX);
    setTraceOffsetY(transform.offsetY);
    setRestoredTracePreferenceKey(tracePreferenceKey);
  }, [projectPath, selectedName, tracePreferenceKey]);

  useEffect(() => {
    if (!tracePreferenceKey || restoredTracePreferenceKey !== tracePreferenceKey) return;
    writeSpriteTraceTransform(projectPath, selectedName, {
      opacity: traceOpacity,
      scale: traceScale,
      offsetX: traceOffsetX,
      offsetY: traceOffsetY,
    });
  }, [
    projectPath,
    selectedName,
    tracePreferenceKey,
    restoredTracePreferenceKey,
    traceOpacity,
    traceScale,
    traceOffsetX,
    traceOffsetY,
  ]);

  const fitSprite = useCallback(() => {
    const source = imageCanvasRef.current;
    const canvas = canvasRef.current;
    if (!source || !canvas) return;
    const rect = canvas.getBoundingClientRect();
    const viewport = focusedFrame
      ? fitSpriteRegionViewport(focusedFrame, rect.width, rect.height)
      : fitSpriteViewport(source.width, source.height, rect.width, rect.height);
    fitViewportOnResize.current = true;
    setZoom(viewport.zoom);
    setOffsetX(viewport.offsetX);
    setOffsetY(viewport.offsetY);
  }, [focusedFrame]);

  const zoomViewportAt = useCallback((scale: number, point?: PointerPoint) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const center = point ?? { x: rect.width / 2, y: rect.height / 2 };
    fitViewportOnResize.current = false;
    const next = zoomSpriteViewport(
      { zoom, offsetX, offsetY },
      center,
      center,
      scale,
    );
    setZoom(next.zoom);
    setOffsetX(next.offsetX);
    setOffsetY(next.offsetY);
  }, [offsetX, offsetY, zoom]);

  const setExactZoom = useCallback((level: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const next = setSpriteViewportZoom({ zoom, offsetX, offsetY }, level,
      { x: rect.width / 2, y: rect.height / 2 });
    fitViewportOnResize.current = false;
    setZoom(next.zoom);
    setOffsetX(next.offsetX);
    setOffsetY(next.offsetY);
  }, [zoom, offsetX, offsetY]);

  const handleWheelZoom = useCallback((event: React.WheelEvent<HTMLCanvasElement>) => {
    event.preventDefault();
    const rect = event.currentTarget.getBoundingClientRect();
    const delta = event.deltaMode === 1
      ? event.deltaY * 16
      : event.deltaMode === 2
        ? event.deltaY * rect.height
        : event.deltaY;
    const point = { x: event.clientX - rect.left, y: event.clientY - rect.top };
    zoomViewportAt(Math.exp(-delta * 0.0015), point);
  }, [zoomViewportAt]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const container = canvas?.parentElement;
    if (!canvas || !container) return;
    const draw = () => {
      const rect = container.getBoundingClientRect();
      const dpr = window.devicePixelRatio || 1;
      canvas.width = Math.max(1, Math.round(rect.width * dpr));
      canvas.height = Math.max(1, Math.round(rect.height * dpr));
      canvas.style.width = `${rect.width}px`;
      canvas.style.height = `${rect.height}px`;
      const context = canvas.getContext("2d");
      if (!context) return;
      context.setTransform(dpr, 0, 0, dpr, 0, 0);
      context.imageSmoothingEnabled = false;
      context.fillStyle = "#181825";
      context.fillRect(0, 0, rect.width, rect.height);
      const source = imageCanvasRef.current;
      if (source) {
        const region = focusedFrame ?? { x: 0, y: 0, width: source.width, height: source.height };
        const viewport = fitViewportOnResize.current && rect.width > 0 && rect.height > 0
          ? (focusedFrame ? fitSpriteRegionViewport(region, rect.width, rect.height)
            : fitSpriteViewport(source.width, source.height, rect.width, rect.height))
          : { zoom, offsetX, offsetY };
        if (fitViewportOnResize.current) {
          if (viewport.zoom !== zoom) setZoom(viewport.zoom);
          if (viewport.offsetX !== offsetX) setOffsetX(viewport.offsetX);
          if (viewport.offsetY !== offsetY) setOffsetY(viewport.offsetY);
        }
        if (focusedFrame) {
          context.save();
          context.beginPath();
          context.rect(viewport.offsetX + region.x * viewport.zoom,
            viewport.offsetY + region.y * viewport.zoom,
            region.width * viewport.zoom, region.height * viewport.zoom);
          context.clip();
        }
        context.drawImage(
          source,
          viewport.offsetX,
          viewport.offsetY,
          source.width * viewport.zoom,
          source.height * viewport.zoom,
        );
        if (traceImage) {
          const width = source.width * viewport.zoom * traceScale / 100;
          const height = source.height * viewport.zoom * traceScale / 100;
          context.globalAlpha = traceOpacity / 100;
          context.drawImage(
            traceImage,
            viewport.offsetX + (source.width * viewport.zoom - width) / 2 + source.width * viewport.zoom * traceOffsetX / 100,
            viewport.offsetY + (source.height * viewport.zoom - height) / 2 + source.height * viewport.zoom * traceOffsetY / 100,
            width,
            height,
          );
          context.globalAlpha = 1;
        }
        if (showPixelGrid && viewport.zoom >= 4) {
          const left = Math.max(region.x, Math.floor(-viewport.offsetX / viewport.zoom));
          const top = Math.max(region.y, Math.floor(-viewport.offsetY / viewport.zoom));
          const right = Math.min(region.x + region.width, Math.ceil((rect.width - viewport.offsetX) / viewport.zoom));
          const bottom = Math.min(region.y + region.height, Math.ceil((rect.height - viewport.offsetY) / viewport.zoom));
          context.strokeStyle = "rgba(255,255,255,0.2)";
          context.lineWidth = 1;
          context.beginPath();
          for (let x = left; x <= right; x++) {
            const screenX = Math.round(viewport.offsetX + x * viewport.zoom) + 0.5;
            context.moveTo(screenX, viewport.offsetY + top * viewport.zoom);
            context.lineTo(screenX, viewport.offsetY + bottom * viewport.zoom);
          }
          for (let y = top; y <= bottom; y++) {
            const screenY = Math.round(viewport.offsetY + y * viewport.zoom) + 0.5;
            context.moveTo(viewport.offsetX + left * viewport.zoom, screenY);
            context.lineTo(viewport.offsetX + right * viewport.zoom, screenY);
          }
          context.stroke();
        }
        if ((mirrorHorizontal || mirrorVertical) && viewport.zoom >= 2) {
          context.strokeStyle = "rgba(249, 226, 175, 0.65)";
          context.lineWidth = 1;
          context.beginPath();
          if (mirrorHorizontal) {
            const centerX = viewport.offsetX + (region.x + region.width / 2) * viewport.zoom;
            context.moveTo(centerX, viewport.offsetY + region.y * viewport.zoom);
            context.lineTo(centerX, viewport.offsetY + (region.y + region.height) * viewport.zoom);
          }
          if (mirrorVertical) {
            const centerY = viewport.offsetY + (region.y + region.height / 2) * viewport.zoom;
            context.moveTo(viewport.offsetX + region.x * viewport.zoom, centerY);
            context.lineTo(viewport.offsetX + (region.x + region.width) * viewport.zoom, centerY);
          }
          context.stroke();
        }
        if (selection) {
          context.strokeStyle = "#f5c2e7";
          context.lineWidth = 1;
          context.setLineDash([4, 3]);
          context.strokeRect(
            Math.round(viewport.offsetX + selection.x * viewport.zoom) + 0.5,
            Math.round(viewport.offsetY + selection.y * viewport.zoom) + 0.5,
            selection.width * viewport.zoom,
            selection.height * viewport.zoom,
          );
          context.setLineDash([]);
        }
        if (focusedFrame) context.restore();
      }
    };
    const observer = new ResizeObserver(draw);
    observer.observe(container);
    draw();
    return () => observer.disconnect();
  }, [imageRevision, offsetX, offsetY, zoom, traceImage, traceOpacity, traceScale, traceOffsetX, traceOffsetY, selection, showPixelGrid, mirrorHorizontal, mirrorVertical, focusedFrame]);

  const pixelAtClient = useCallback((clientX: number, clientY: number) => {
    const canvas = canvasRef.current;
    const source = imageCanvasRef.current;
    if (!canvas || !source) return null;
    const rect = canvas.getBoundingClientRect();
    const pixel = spritePixelAt(
      clientX - rect.left,
      clientY - rect.top,
      { zoom, offsetX, offsetY },
      source.width,
      source.height,
    );
    if (pixel && focusedFrame && (pixel.x < focusedFrame.x || pixel.y < focusedFrame.y ||
        pixel.x >= focusedFrame.x + focusedFrame.width || pixel.y >= focusedFrame.y + focusedFrame.height)) return null;
    return pixel;
  }, [offsetX, offsetY, zoom, focusedFrame]);

  const clampedPixelAtClient = useCallback((clientX: number, clientY: number) => {
    const canvas = canvasRef.current;
    const source = imageCanvasRef.current;
    if (!canvas || !source) return null;
    const rect = canvas.getBoundingClientRect();
    const area = focusedFrame ?? { x: 0, y: 0, width: source.width, height: source.height };
    return {
      x: Math.max(area.x, Math.min(area.x + area.width - 1, Math.floor((clientX - rect.left - offsetX) / zoom))),
      y: Math.max(area.y, Math.min(area.y + area.height - 1, Math.floor((clientY - rect.top - offsetY) / zoom))),
    };
  }, [offsetX, offsetY, zoom, focusedFrame]);

  const selectEntireSprite = useCallback(() => {
    const source = imageCanvasRef.current;
    if (!source || loading || saving) return;
    setSelection(focusedFrame ?? { x: 0, y: 0, width: source.width, height: source.height });
    setTool("select");
  }, [loading, saving, focusedFrame]);

  /** Opt-in RMXP walk-sheet navigation; changing frame never changes pixels. */
  const selectWalkFrame = useCallback((index: number) => {
    const source = imageCanvasRef.current;
    if (!source || loading || saving || activePaintPointer.current !== null || activeSelection.current !== null || pointerPositions.current.size > 0) return;
    const frame = getWalkSpriteFrame(source.width, source.height, index);
    if (!frame) return;
    setWalkFrameIndex(index);
    setSelection({ x: frame.x, y: frame.y, width: frame.width, height: frame.height });
    setMoveSelectedPixels(false);
    if (walkFrameFocus) fitViewportOnResize.current = true;
    else setTool("select");
    setError(null);
  }, [loading, saving, walkFrameFocus]);

  const copyWalkFrame = useCallback(() => {
    const source = imageCanvasRef.current;
    const image = imageDataRef.current;
    if (!source || !image || loading || saving) return;
    const frame = getWalkSpriteFrame(source.width, source.height, walkFrameIndex);
    if (!frame) return;
    const copied = copySpriteSelection(image.data, source.width, source.height, frame);
    if (!copied) {
      setError("This frame exceeds the one-million-pixel clipboard limit");
      return;
    }
    setClipboard(copied);
    selectWalkFrame(walkFrameIndex);
  }, [loading, saving, selectWalkFrame, walkFrameIndex]);

  const nudgeSelection = useCallback((dx: number, dy: number) => {
    const source = imageCanvasRef.current;
    const image = imageDataRef.current;
    if (!source || !image || !selection || loading || saving || activePaintPointer.current !== null) return;
    const next = moveSpriteSelection(selection, dx, dy, source.width, source.height);
    if (!next || (next.x === selection.x && next.y === selection.y)) return;
    if (focusedFrame && (next.x < focusedFrame.x || next.y < focusedFrame.y ||
        next.x + next.width > focusedFrame.x + focusedFrame.width ||
        next.y + next.height > focusedFrame.y + focusedFrame.height)) return;
    if (moveSelectedPixels) {
      const action = moveSpritePixels(image.data, source.width, source.height,
        selection, next.x - selection.x, next.y - selection.y,
        duplicateSelectedPixels ? "duplicate" : "move");
      if (!action) return;
      if (!historyRef.current.push(action)) {
        applySpritePixelAction(image.data, action, "before");
        setError("This move exceeds the sprite undo limit");
        return;
      }
      spriteEditRevision.current += 1;
      source.getContext("2d")?.putImageData(image, 0, 0);
      setSpritePalette([]);
      setDirty(true);
      updateDirty("sprite-editor", true);
      setImageRevision((value) => value + 1);
      setError(null);
    }
    setSelection(next);
  }, [duplicateSelectedPixels, loading, moveSelectedPixels, saving, selection, updateDirty, focusedFrame]);

  const copySelection = useCallback((cut = false) => {
    const source = imageCanvasRef.current;
    const imageData = imageDataRef.current;
    if (!source || !imageData || !selection) return false;
    if (selection.width * selection.height > 1_000_000) {
      setError("Selection exceeds the one-million-pixel clipboard limit");
      return false;
    }
    const copied = copySpriteSelection(imageData.data, source.width, source.height, selection);
    if (!copied) return false;
    setClipboard(copied);
    if (!cut) return true;

    const action = clearSpriteSelection(imageData.data, source.width, source.height, selection);
    if (!action) return true;
    if (!historyRef.current.push(action)) {
      applySpritePixelAction(imageData.data, action, "before");
      setError("This cut exceeds the one-million-pixel undo limit");
      return false;
    }
    spriteEditRevision.current += 1;
    source.getContext("2d")?.putImageData(imageData, 0, 0);
    setDirty(true);
    updateDirty("sprite-editor", true);
    setImageRevision((value) => value + 1);
    return true;
  }, [selection, updateDirty]);

  const pasteSelection = useCallback((targetSelection?: SpriteSelection, requireExactSize = false) => {
    const source = imageCanvasRef.current;
    const imageData = imageDataRef.current;
    const destination = targetSelection ?? editArea;
    if (!source || !imageData || !clipboard || !destination) return false;
    // Whole-frame paste must not overflow into an adjacent animation frame.
    if (requireExactSize && (clipboard.width !== destination.width || clipboard.height !== destination.height)) {
      setError("Clipboard dimensions must match the selected walk frame");
      return false;
    }
    if (focusedFrame && (destination.x < focusedFrame.x || destination.y < focusedFrame.y ||
        destination.x + clipboard.width > focusedFrame.x + focusedFrame.width ||
        destination.y + clipboard.height > focusedFrame.y + focusedFrame.height)) {
      setError("Clipboard would extend beyond the focused walking frame");
      return false;
    }
    const action = pasteSpriteSelection(
      imageData.data, source.width, source.height, clipboard,
      { x: destination.x, y: destination.y },
      preserveTransparentPaste ? "preserve" : "replace",
    );
    if (!action) return true;
    if (!historyRef.current.push(action)) {
      applySpritePixelAction(imageData.data, action, "before");
      setError("This paste exceeds the one-million-pixel undo limit");
      return false;
    }
    spriteEditRevision.current += 1;
    source.getContext("2d")?.putImageData(imageData, 0, 0);
    setSelection(normalizeSpriteSelection(
      { x: destination.x, y: destination.y },
      {
        x: destination.x + Math.min(clipboard.width, source.width - destination.x) - 1,
        y: destination.y + Math.min(clipboard.height, source.height - destination.y) - 1,
      },
      source.width, source.height,
    ));
    setDirty(true);
    updateDirty("sprite-editor", true);
    setSpritePalette([]);
    setError(null);
    setImageRevision((value) => value + 1);
    return true;
  }, [clipboard, preserveTransparentPaste, editArea, updateDirty, focusedFrame]);

  const pasteWalkFrame = useCallback(() => {
    const source = imageCanvasRef.current;
    if (!source || loading || saving || activePaintPointer.current !== null) return;
    const frame = getWalkSpriteFrame(source.width, source.height, walkFrameIndex);
    if (!frame) return;
    setSelection({ x: frame.x, y: frame.y, width: frame.width, height: frame.height });
    setMoveSelectedPixels(false);
    setTool("select");
    pasteSelection(frame, true);
  }, [loading, pasteSelection, saving, walkFrameIndex]);

  /** Clear only the active RMXP walk frame, independently of a stale manual
   * selection. Preserve the existing undo and Save All transaction contract. */
  const clearWalkFrame = useCallback(() => {
    const source = imageCanvasRef.current;
    const image = imageDataRef.current;
    if (!source || !image || loading || saving || activePaintPointer.current !== null) return;
    const frame = getWalkSpriteFrame(source.width, source.height, walkFrameIndex);
    if (!frame) return;
    if (frame.width * frame.height > 1_000_000) {
      setError("This frame exceeds the one-million-pixel edit limit");
      return;
    }
    const action = clearSpriteSelection(image.data, source.width, source.height, frame);
    if (!action) return;
    if (!historyRef.current.push(action)) {
      applySpritePixelAction(image.data, action, "before");
      setError("This frame clear exceeds the sprite undo limit");
      return;
    }
    spriteEditRevision.current += 1;
    source.getContext("2d")?.putImageData(image, 0, 0);
    setSelection({ x: frame.x, y: frame.y, width: frame.width, height: frame.height });
    setMoveSelectedPixels(false);
    setTool("select");
    setSpritePalette([]);
    setDirty(true);
    updateDirty("sprite-editor", true);
    setError(null);
    setImageRevision(value => value + 1);
  }, [loading, saving, updateDirty, walkFrameIndex]);

  /** Frame-scoped flip: never depends on the manual selection, so adjacent
   * RMXP animation cells cannot be changed by a stale selection. */
  const flipWalkFrame = useCallback((axis: "horizontal" | "vertical" | "rotate180") => {
    const source = imageCanvasRef.current;
    const image = imageDataRef.current;
    if (!source || !image || loading || saving || activePaintPointer.current !== null) return;
    const frame = getWalkSpriteFrame(source.width, source.height, walkFrameIndex);
    if (!frame) return;
    if (frame.width * frame.height > 1_000_000) {
      setError("This frame exceeds the one-million-pixel edit limit");
      return;
    }
    const action = flipSpritePixels(image.data, source.width, source.height, axis, frame);
    if (!action) return;
    if (!historyRef.current.push(action)) {
      applySpritePixelAction(image.data, action, "before");
      setError("This frame transform exceeds the sprite undo limit");
      return;
    }
    spriteEditRevision.current += 1;
    source.getContext("2d")?.putImageData(image, 0, 0);
    setSelection({ x: frame.x, y: frame.y, width: frame.width, height: frame.height });
    setMoveSelectedPixels(false);
    setTool("select");
    setSpritePalette([]);
    setDirty(true);
    updateDirty("sprite-editor", true);
    setError(null);
    setImageRevision(value => value + 1);
  }, [loading, saving, updateDirty, walkFrameIndex]);

  /** A quarter-turn is lossless only for square frames. Reject rectangular
   * RMXP frames instead of resizing or writing into neighbouring cells. */
  const rotateWalkFrameQuarter = useCallback((direction: "clockwise" | "counterclockwise") => {
    const source = imageCanvasRef.current;
    const image = imageDataRef.current;
    if (!source || !image || loading || saving || activePaintPointer.current !== null) return;
    const frame = getWalkSpriteFrame(source.width, source.height, walkFrameIndex);
    if (!frame) return;
    if (frame.width !== frame.height) {
      setError("90-degree rotation requires a square walking frame");
      return;
    }
    if (frame.width * frame.height > 1_000_000) {
      setError("This frame exceeds the one-million-pixel edit limit");
      return;
    }
    const action = rotateSquareSpritePixels(image.data, source.width, source.height, direction, frame);
    if (!action) return;
    if (!historyRef.current.push(action)) {
      applySpritePixelAction(image.data, action, "before");
      setError("This frame rotation exceeds the sprite undo limit");
      return;
    }
    spriteEditRevision.current += 1;
    source.getContext("2d")?.putImageData(image, 0, 0);
    setSelection({ x: frame.x, y: frame.y, width: frame.width, height: frame.height });
    setMoveSelectedPixels(false);
    setTool("select");
    setSpritePalette([]);
    setDirty(true);
    updateDirty("sprite-editor", true);
    setError(null);
    setImageRevision(value => value + 1);
  }, [loading, saving, updateDirty, walkFrameIndex]);

  const refreshSpritePalette = useCallback(() => {
    const image = imageDataRef.current;
    if (!image) return;
    if (image.width * image.height > 1_000_000) {
      setError("Palette extraction is limited to one million pixels");
      return;
    }
    setSpritePalette(extractSpritePalette(image.data, image.width, image.height));
    setError(null);
  }, []);

  const transformSprite = useCallback((operation: "horizontal" | "vertical" | "rotate180" | "clockwise" | "counterclockwise" | "replace" | "lighten" | "darken" | "grayscale" | "invert" | "contrast-up" | "contrast-down" | "hue-forward" | "hue-backward" | "posterize" | "alpha-threshold") => {
    const source = imageCanvasRef.current;
    const image = imageDataRef.current;
    if (!source || !image || loading || saving || activePaintPointer.current !== null) return;
    const area = editArea ?? { x: 0, y: 0, width: source.width, height: source.height };
    if (area.width * area.height > 1_000_000) {
      setError("Select at most one million pixels for a bulk edit");
      return;
    }
    if ((operation === "clockwise" || operation === "counterclockwise") && area.width !== area.height) {
      setError("90° rotation requires a square selection or square sprite; select a square region first");
      return;
    }
    const action = operation === "posterize" || operation === "alpha-threshold"
      ? simplifySpritePixels(image.data, source.width, source.height, operation, operation === "posterize" ? posterizeLevels : alphaCutoff, area)
      : operation === "hue-forward" || operation === "hue-backward"
      ? shiftSpriteHue(image.data, source.width, source.height, operation === "hue-forward" ? 30 : -30, area)
      : operation === "grayscale" || operation === "invert" || operation === "contrast-up" || operation === "contrast-down"
      ? transformSpriteColors(image.data, source.width, source.height, operation, area)
      : operation === "lighten" || operation === "darken"
      ? adjustSpriteBrightness(image.data, source.width, source.height, operation === "lighten" ? 16 : -16, area)
      : operation === "replace"
      ? replaceSpriteColor(image.data, source.width, source.height, replaceFrom, brushColor, area, replaceTolerance)
      : operation === "clockwise" || operation === "counterclockwise"
        ? rotateSquareSpritePixels(image.data, source.width, source.height, operation, area)
        : flipSpritePixels(image.data, source.width, source.height, operation, area);
    if (!action) return;
    if (!historyRef.current.push(action)) {
      applySpritePixelAction(image.data, action, "before");
      setError("This edit exceeds the sprite undo limit");
      return;
    }
    spriteEditRevision.current += 1;
    source.getContext("2d")?.putImageData(image, 0, 0);
    setSpritePalette([]);
    setDirty(true);
    updateDirty("sprite-editor", true);
    setImageRevision((value) => value + 1);
    setError(null);
  }, [alphaCutoff, brushColor, loading, posterizeLevels, replaceFrom, replaceTolerance, saving, editArea, updateDirty]);

  const exportCurrentSprite = useCallback(async () => {
    const source = imageCanvasRef.current;
    if (!source || loading || saving || exporting) return;
    setExporting(true);
    setExportStatus(null);
    setError(null);
    try {
      const name = saveMode === "copy" ? targetName.trim() : selectedName;
      const result = await exportSpritePng(source.toDataURL("image/png"), name || importedSpriteName || selectedName);
      setExportStatus(result === "saved" ? "PNG saved to selected document"
        : result === "cancelled" ? "PNG export cancelled" : "PNG download requested");
    } catch (cause) {
      setError(`Sprite PNG export failed: ${cause}`);
    } finally {
      setExporting(false);
    }
  }, [exporting, importedSpriteName, loading, saveMode, saving, selectedName, targetName]);

  const paintPixel = useCallback((clientX: number, clientY: number, deferRender = false) => {
    const source = imageCanvasRef.current;
    const context = source?.getContext("2d");
    const imageData = imageDataRef.current;
    const pixel = pixelAtClient(clientX, clientY);
    if (!source || !context || !imageData || !pixel) return false;
    if (tool === "eyedropper") {
      const sampled = spriteColorAt(imageData.data, source.width, source.height, pixel.x, pixel.y);
      if (sampled) setBrushColor(sampled);
      return false;
    }

    let action: SpritePixelAction | null = null;
    try {
      if (tool === "fill" || tool === "match-fill") {
        historyRef.current.begin();
        action = tool === "match-fill"
          ? fillMatchingSpritePixels(imageData.data, source.width, source.height, pixel.x, pixel.y, brushColor, editArea)
          : fillSpritePixels(imageData.data, source.width, source.height, pixel.x, pixel.y, brushColor, editArea);
        if (action) {
          if (!historyRef.current.push(action)) {
            applySpritePixelAction(imageData.data, action, "before");
            setError("This fill exceeds the one-million-pixel undo limit");
            return false;
          }
        }
      } else if (tool === "brush" || tool === "eraser") {
        action = paintSpritePixels(
          imageData.data,
          source.width,
          source.height,
          pixel.x,
          pixel.y,
          brushColor,
          brushSize,
          tool === "eraser",
          mirrorHorizontal,
          mirrorVertical,
          editArea,
          focusedFrame,
        );
        if (action && !historyRef.current.record(action)) {
          applySpritePixelAction(imageData.data, action, "before");
          setError("This stroke exceeds the one-million-pixel undo limit");
          return false;
        }
      }
    } catch (cause) {
      setError(String(cause));
      return false;
    }
    if (!action) return false;
    spriteEditRevision.current += 1;

    if (!deferRender) {
      context.putImageData(imageData, 0, 0);
      setDirty(true);
      updateDirty("sprite-editor", true);
      setImageRevision((value) => value + 1);
    }
    return true;
  }, [brushColor, brushSize, pixelAtClient, tool, updateDirty, mirrorHorizontal, mirrorVertical, editArea, focusedFrame]);

  const paintStrokeTo = useCallback((clientX: number, clientY: number) => {
    const canvas = canvasRef.current;
    const current = pixelAtClient(clientX, clientY);
    if (!canvas || !current) {
      lastPaintPixel.current = null;
      return;
    }
    const source = imageCanvasRef.current;
    const imageData = imageDataRef.current;
    const context = source?.getContext("2d");
    if (!source || !imageData || !context) return;
    const rect = canvas.getBoundingClientRect();
    const previous = lastPaintPixel.current ?? current;
    let changed = false;
    for (const pixel of rasterizeSpriteLine(previous, current)) {
      changed = paintPixel(
        rect.left + offsetX + (pixel.x + 0.5) * zoom,
        rect.top + offsetY + (pixel.y + 0.5) * zoom,
        true,
      ) || changed;
    }
    if (changed) {
      context.putImageData(imageData, 0, 0);
      setDirty(true);
      updateDirty("sprite-editor", true);
      setImageRevision((value) => value + 1);
    }
    lastPaintPixel.current = current;
  }, [offsetX, offsetY, paintPixel, pixelAtClient, updateDirty, zoom]);

  const undoSprite = useCallback(() => {
    const imageData = imageDataRef.current;
    const source = imageCanvasRef.current;
    if (!imageData || !source || !historyRef.current.undo(imageData.data)) return;
    spriteEditRevision.current += 1;
    source.getContext("2d")?.putImageData(imageData, 0, 0);
    setDirty(true);
    updateDirty("sprite-editor", true);
    setImageRevision((value) => value + 1);
  }, [updateDirty]);

  const redoSprite = useCallback(() => {
    const imageData = imageDataRef.current;
    const source = imageCanvasRef.current;
    if (!imageData || !source || !historyRef.current.redo(imageData.data)) return;
    spriteEditRevision.current += 1;
    source.getContext("2d")?.putImageData(imageData, 0, 0);
    setDirty(true);
    updateDirty("sprite-editor", true);
    setImageRevision((value) => value + 1);
  }, [updateDirty]);

  const cancelStroke = useCallback(() => {
    const imageData = imageDataRef.current;
    const source = imageCanvasRef.current;
    if (!imageData || !source || !historyRef.current.cancel(imageData.data)) return;
    spriteEditRevision.current += 1;
    source.getContext("2d")?.putImageData(imageData, 0, 0);
    setDirty(dirtyBeforeStroke.current);
    updateDirty("sprite-editor", dirtyBeforeStroke.current);
    setImageRevision((value) => value + 1);
  }, [updateDirty]);

  const saveSprite = useCallback((): Promise<void> => {
    // The editor button and global Save All share one write transaction.
    // In particular, concurrent copy requests must never create duplicates.
    if (spriteSaveInFlight.current) return spriteSaveInFlight.current;
    const run = async () => {
      const source = imageCanvasRef.current;
      const importedCandidate = importedSpriteName !== null;
      if (!source || (!selectedName && !importedCandidate)) {
        throw new Error("No character sprite is selected");
      }
      if (importedCandidate && saveMode !== "copy") {
        throw new Error("Imported sprites must be saved as a new copy");
      }
      if (saveMode === "original" &&
          !(await confirmEditor(`Replace the original ${selectedName}.png character graphic?`))) {
        throw new Error("Original sprite replacement cancelled; edits remain unsaved");
      }
      const savedRevision = spriteEditRevision.current;
      setSaving(true);
      setError(null);
      try {
        const imageData = source.toDataURL("image/png");
        const savedName = importedCandidate
          ? await importPrivateProjectSprite(projectPath, targetName.trim(), imageData)
          : await savePrivateProjectSprite(
              projectPath,
              selectedName,
              saveMode === "copy" ? targetName.trim() : selectedName,
              saveMode,
              imageData,
            );
        setNames((current) => current.includes(savedName) ? current : [...current, savedName].sort((a, b) => a.localeCompare(b)));
        const hasNewerEdits = spriteEditRevision.current !== savedRevision;
        if (!hasNewerEdits && activePaintPointer.current === null) {
          setSelectedName(savedName);
          setImportedSpriteName(null);
          setTargetName(`${savedName}_copy`);
          setSaveMode("original");
          setDirty(false);
          updateDirty("sprite-editor", false);
        } else {
          if (saveMode === "copy") setTargetName(`${savedName}_copy`);
          setDirty(hasNewerEdits);
          updateDirty("sprite-editor", hasNewerEdits);
        }
        clearImageCache();
        onSaved();
      } catch (cause) {
        setError(`Sprite save failed: ${cause}`);
        throw cause;
      } finally {
        setSaving(false);
      }
    };
    const operation = run().finally(() => {
      if (spriteSaveInFlight.current === operation) spriteSaveInFlight.current = null;
    });
    spriteSaveInFlight.current = operation;
    return operation;
  }, [importedSpriteName, onSaved, projectPath, saveMode, selectedName, targetName, updateDirty]);

  const discardImportedSprite = useCallback(() => {
    spriteImportId.current += 1;
    if (spriteImportUrl.current) URL.revokeObjectURL(spriteImportUrl.current);
    spriteImportUrl.current = null;
    if (importedSpriteName !== null) {
      setTargetName(selectedName ? `${selectedName}_copy` : "");
      setSaveMode("copy");
    }
    setImportedSpriteName(null);
    setSpritePalette([]);
    setExportStatus(null);
    setDirty(false);
    updateDirty("sprite-editor", false);
    setSelection(null);
    setClipboard(null);
    setWalkSheetMode(false);
    setWalkFrameFocus(false);
    setWalkFramePickerOpen(false);
    setWalkFrameIndex(0);
    setWalkPreviewOpen(false);
    setWalkPreviewPlaying(false);
    setError(null);
    imageCanvasRef.current = null;
    imageDataRef.current = null;
    historyRef.current.clear();
    pointerPositions.current.clear();
    activePaintPointer.current = null;
    pendingTouchPaint.current = null;
    lastPaintPixel.current = null;
    activePan.current = null;
    activeTracePan.current = null;
    activeSelection.current = null;
    pinchStart.current = null;
    setImageRevision(value => value + 1);
    if (selectedName) {
      setLoading(true);
      setProjectSpriteReload((value) => value + 1);
    } else {
      setLoading(false);
    }
  }, [importedSpriteName, selectedName, updateDirty]);

  // Both imported candidates and edited project assets use the cancellable
  // source reload effect; an abandoned asynchronous decode cannot overwrite
  // a subsequently selected sprite or project.
  const cancelSprite = discardImportedSprite;

  const requestDiscardEdits = useCallback(async () => {
    if (!dirty || saving || loading || spriteSaveInFlight.current) return;
    const generation = spriteImportId.current;
    if (await confirmEditor("Discard unsaved sprite edits and reload the saved graphic?")) {
      if (generation === spriteImportId.current && !spriteSaveInFlight.current) cancelSprite();
    }
  }, [cancelSprite, dirty, loading, saving]);

  useEditorRegistration("sprite-editor", saveSprite, cancelSprite, dirty);

  const requestClose = useCallback(async () => {
    if (dirty) {
      const save = await confirmEditor("Save sprite edits before closing?");
      if (save) {
        try {
          await saveSprite();
        } catch {
          return;
        }
      } else {
        cancelSprite();
      }
    }
    onClose();
  }, [cancelSprite, dirty, onClose, saveSprite]);

  const handlePointerDown = (event: React.PointerEvent<HTMLCanvasElement>) => {
    event.preventDefault();
    if (loading) return;
    if (event.pointerType !== "touch" && event.button !== 0 && event.button !== 1) return;
    const point = { x: event.clientX, y: event.clientY };
    pointerPositions.current.set(event.pointerId, point);
    try { event.currentTarget.setPointerCapture(event.pointerId); } catch { /* WebView capture may be unavailable. */ }
    if (event.pointerType === "touch" && pointerPositions.current.size >= 2) {
      const points = [...pointerPositions.current.values()];
      const center = { x: (points[0].x + points[1].x) / 2, y: (points[0].y + points[1].y) / 2 };
      pinchStart.current = {
        mode: traceImage && positionTraceWithTouch ? "trace" : "sprite",
        distance: Math.hypot(points[0].x - points[1].x, points[0].y - points[1].y),
        center,
        viewport: { zoom, offsetX, offsetY },
        trace: { scale: traceScale, offsetX: traceOffsetX, offsetY: traceOffsetY },
      };
      if (activeSelection.current) {
        setSelection(activeSelection.current.previous);
        activeSelection.current = null;
      }
      fitViewportOnResize.current = false;
      cancelStroke();
      activePaintPointer.current = null;
      pendingTouchPaint.current = null;
      lastPaintPixel.current = null;
      activePan.current = null;
      activeTracePan.current = null;
      return;
    }
    if (traceImage && positionTraceWithTouch) {
      activeTracePan.current = { id: event.pointerId, point, x: traceOffsetX, y: traceOffsetY };
      return;
    }
    if (tool === "select") {
      const pixel = pixelAtClient(event.clientX, event.clientY);
      if (!pixel) return;
      activeSelection.current = { id: event.pointerId, start: pixel, previous: selection };
      setSelection(normalizeSpriteSelection(pixel, pixel, imageCanvasRef.current!.width, imageCanvasRef.current!.height));
      return;
    }
    if (tool === "fill" || tool === "match-fill" || tool === "eyedropper") {
      if (event.pointerType === "touch") {
        pendingTouchPaint.current = { id: event.pointerId, point };
      } else {
        paintPixel(event.clientX, event.clientY);
      }
      return;
    }
    if (tool === "pan" || event.button === 1) {
      lastPaintPixel.current = null;
      fitViewportOnResize.current = false;
      activePan.current = { id: event.pointerId, point, x: offsetX, y: offsetY };
    } else {
      dirtyBeforeStroke.current = dirty;
      historyRef.current.begin();
      activePaintPointer.current = event.pointerId;
      if (event.pointerType === "touch") {
        pendingTouchPaint.current = { id: event.pointerId, point };
      } else {
        lastPaintPixel.current = pixelAtClient(event.clientX, event.clientY);
        paintStrokeTo(event.clientX, event.clientY);
      }
    }
  };

  const handlePointerMove = (event: React.PointerEvent<HTMLCanvasElement>) => {
    if (loading) return;
    const point = { x: event.clientX, y: event.clientY };
    if (!pointerPositions.current.has(event.pointerId)) return;
    pointerPositions.current.set(event.pointerId, point);
    const points = [...pointerPositions.current.values()];
    const pinch = pinchStart.current;
    if (pinch && points.length >= 2) {
      const center = {
        x: (points[0].x + points[1].x) / 2,
        y: (points[0].y + points[1].y) / 2,
      };
      const distance = Math.hypot(points[0].x - points[1].x, points[0].y - points[1].y);
      const rect = event.currentTarget.getBoundingClientRect();
      if (pinch.mode === "trace") {
        const source = imageCanvasRef.current;
        if (!source || pinch.distance <= 0) return;
        const trace = zoomSpriteTraceTransform(
          pinch.trace,
          pinch.viewport,
          source.width,
          source.height,
          { x: pinch.center.x - rect.left, y: pinch.center.y - rect.top },
          { x: center.x - rect.left, y: center.y - rect.top },
          distance / pinch.distance,
        );
        setTraceScale(trace.scale);
        setTraceOffsetX(trace.offsetX);
        setTraceOffsetY(trace.offsetY);
        return;
      }
      const next = zoomSpriteViewport(
        pinch.viewport,
        { x: pinch.center.x - rect.left, y: pinch.center.y - rect.top },
        { x: center.x - rect.left, y: center.y - rect.top },
        pinch.distance > 0 ? distance / pinch.distance : 1,
      );
      fitViewportOnResize.current = false;
      setZoom(next.zoom);
      setOffsetX(next.offsetX);
      setOffsetY(next.offsetY);
      return;
    }
    const selecting = activeSelection.current;
    if (selecting?.id === event.pointerId) {
      const source = imageCanvasRef.current;
      const pixel = clampedPixelAtClient(event.clientX, event.clientY);
      if (source && pixel) {
        setSelection(normalizeSpriteSelection(selecting.start, pixel, source.width, source.height));
      }
    } else if (activePan.current?.id === event.pointerId) {
      const pan = activePan.current;
      fitViewportOnResize.current = false;
      setOffsetX(pan.x + point.x - pan.point.x);
      setOffsetY(pan.y + point.y - pan.point.y);
    } else if (activeTracePan.current?.id === event.pointerId) {
      const source = imageCanvasRef.current;
      if (!source) return;
      const tracePan = activeTracePan.current;
      setTraceOffsetX(Math.max(-100, Math.min(100,
        tracePan.x + (point.x - tracePan.point.x) / (source.width * zoom) * 100,
      )));
      setTraceOffsetY(Math.max(-100, Math.min(100,
        tracePan.y + (point.y - tracePan.point.y) / (source.height * zoom) * 100,
      )));
    } else if (pendingTouchPaint.current?.id === event.pointerId) {
      if (tool === "fill" || tool === "match-fill" || tool === "eyedropper") return;
      const start = pendingTouchPaint.current.point;
      pendingTouchPaint.current = null;
      lastPaintPixel.current = pixelAtClient(start.x, start.y);
      paintStrokeTo(point.x, point.y);
    } else if (activePaintPointer.current === event.pointerId) {
      paintStrokeTo(event.clientX, event.clientY);
    }
  };

  const handlePointerEnd = (event: React.PointerEvent<HTMLCanvasElement>, commitTap: boolean) => {
    const selecting = activeSelection.current;
    if (selecting?.id === event.pointerId) {
      const source = imageCanvasRef.current;
      const pixel = commitTap
        ? clampedPixelAtClient(event.clientX, event.clientY)
        : null;
      if (!commitTap) {
        setSelection(selecting.previous);
      } else if (source && pixel) {
        setSelection(normalizeSpriteSelection(selecting.start, pixel, source.width, source.height));
      }
      activeSelection.current = null;
      pointerPositions.current.delete(event.pointerId);
      if (pointerPositions.current.size < 2) pinchStart.current = null;
      return;
    }
    const pinch = pinchStart.current;
    const wasPinching = pinch !== null;
    const pending = pendingTouchPaint.current;
    if (commitTap && pending?.id === event.pointerId) {
      paintPixel(pending.point.x, pending.point.y);
    }
    if (commitTap && activePaintPointer.current === event.pointerId && !pending) {
      paintStrokeTo(event.clientX, event.clientY);
    }
    if (pending?.id === event.pointerId) pendingTouchPaint.current = null;
    pointerPositions.current.delete(event.pointerId);
    if (activePaintPointer.current === event.pointerId) {
      if (commitTap) {
        if (historyRef.current.commit()) setHistoryRevision((value) => value + 1);
      } else {
        cancelStroke();
      }
      activePaintPointer.current = null;
    }
    lastPaintPixel.current = null;
    if (activePan.current?.id === event.pointerId) activePan.current = null;
    if (activeTracePan.current?.id === event.pointerId) activeTracePan.current = null;
    if (wasPinching && pointerPositions.current.size === 1) {
      const [remainingId, remainingPoint] = [...pointerPositions.current.entries()][0];
      if (pinch.mode === "trace") {
        activeTracePan.current = {
          id: remainingId,
          point: remainingPoint,
          x: traceOffsetX,
          y: traceOffsetY,
        };
      } else {
        activePan.current = {
          id: remainingId,
          point: remainingPoint,
          x: offsetX,
          y: offsetY,
        };
      }
    }
    if (pointerPositions.current.size < 2) pinchStart.current = null;
  };
  const handlePointerUp = (event: React.PointerEvent<HTMLCanvasElement>) => handlePointerEnd(event, true);
  const handlePointerCancel = (event: React.PointerEvent<HTMLCanvasElement>) => handlePointerEnd(event, false);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      const shortcut = resolveSpriteShortcut(event);
      if (!shortcut) return;
      if (shortcut.type === "undo") {
        event.preventDefault();
        undoSprite();
      } else if (shortcut.type === "redo") {
        event.preventDefault();
        redoSprite();
      } else if (shortcut.type === "copy") {
        event.preventDefault();
        copySelection();
      } else if (shortcut.type === "cut") {
        event.preventDefault();
        copySelection(true);
      } else if (shortcut.type === "paste") {
        event.preventDefault();
        pasteSelection();
      } else {
        event.preventDefault();
        setTool(shortcut.tool);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [copySelection, pasteSelection, redoSprite, undoSprite]);

  const resetTraceAlignment = () => {
    setTraceOpacity(DEFAULT_SPRITE_TRACE_TRANSFORM.opacity);
    setTraceScale(DEFAULT_SPRITE_TRACE_TRANSFORM.scale);
    setTraceOffsetX(DEFAULT_SPRITE_TRACE_TRANSFORM.offsetX);
    setTraceOffsetY(DEFAULT_SPRITE_TRACE_TRANSFORM.offsetY);
  };

  const removeTrace = () => {
    traceLoadId.current += 1;
    if (traceUrl.current) URL.revokeObjectURL(traceUrl.current);
    traceUrl.current = null;
    setTraceImage(null);
    setPositionTraceWithTouch(false);
    activeTracePan.current = null;
    if (pinchStart.current?.mode === "trace") pinchStart.current = null;
    setTraceOffsetX(0);
    setTraceOffsetY(0);
  };

  const handleTraceFile = (file?: File) => {
    if (!file) return;
    if (file.type && !file.type.startsWith("image/")) {
      setError("Trace overlay must be an image");
      return;
    }
    if (file.size > 32 * 1024 * 1024) {
      setError("Trace overlay must be 32 MiB or smaller");
      return;
    }
    const loadId = ++traceLoadId.current;
    if (traceUrl.current) URL.revokeObjectURL(traceUrl.current);
    const url = URL.createObjectURL(file);
    traceUrl.current = url;
    const image = new Image();
    image.onload = () => {
      if (loadId !== traceLoadId.current) return;
      if (image.width * image.height > 16_777_216) {
        setError("Trace overlay exceeds the 16-megapixel image limit");
        URL.revokeObjectURL(url);
        if (traceUrl.current === url) traceUrl.current = null;
        return;
      }
      setTraceImage(image);
      setError(null);
    };
    image.onerror = () => {
      if (loadId !== traceLoadId.current) return;
      setError("Could not load trace overlay");
      URL.revokeObjectURL(url);
      if (traceUrl.current === url) traceUrl.current = null;
    };
    image.src = url;
  };

  // The first project sprite opens once the list arrives, and would replace an import made before then.
  const listing = loading && listedProjectPath !== projectPath;
  const handleSpriteImport = (file?: File) => {
    if (!file) return;
    if (file.type && !file.type.startsWith("image/")) {
      setError("Imported sprite must be an image");
      return;
    }
    if (file.size > 32 * 1024 * 1024) {
      setError("Imported sprite must be 32 MiB or smaller");
      return;
    }
    const loadId = ++spriteImportId.current;
    if (spriteImportUrl.current) URL.revokeObjectURL(spriteImportUrl.current);
    const url = URL.createObjectURL(file);
    spriteImportUrl.current = url;
    setLoading(true);
    setError(null);
    const image = new Image();
    const finish = () => {
      URL.revokeObjectURL(url);
      if (spriteImportUrl.current === url) spriteImportUrl.current = null;
      if (loadId === spriteImportId.current) setLoading(false);
    };
    image.onload = () => {
      if (loadId !== spriteImportId.current) {
        finish();
        return;
      }
      if (image.width <= 0 || image.height <= 0 || image.width * image.height > 16_777_216) {
        setError("Imported sprite exceeds the 16-megapixel edit limit");
        finish();
        return;
      }
      const source = document.createElement("canvas");
      source.width = image.width;
      source.height = image.height;
      const context = source.getContext("2d");
      if (!context) {
        setError("Sprite canvas is unavailable");
        finish();
        return;
      }
      context.imageSmoothingEnabled = false;
      context.drawImage(image, 0, 0);
      try {
        imageCanvasRef.current = source;
        imageDataRef.current = context.getImageData(0, 0, source.width, source.height);
      } catch (cause) {
        imageCanvasRef.current = null;
        imageDataRef.current = null;
        setError(`Could not read imported sprite pixels: ${cause}`);
        finish();
        return;
      }
      historyRef.current.clear();
      setSelection(null);
      setClipboard(null);
      setSpritePalette([]);
      setExportStatus(null);
      setImportedSpriteName(file.name);
      setWalkPreviewOpen(false);
      setWalkPreviewPlaying(false);
      setWalkSheetMode(false);
      setWalkFrameFocus(false);
      setWalkFramePickerOpen(false);
      setWalkFrameIndex(0);
      setTargetName(importedSpriteCopyName(file.name));
      setSaveMode("copy");
      setDirty(true);
      updateDirty("sprite-editor", true);
      spriteEditRevision.current += 1;
      fitViewportOnResize.current = true;
      const bounds = canvasRef.current?.parentElement?.getBoundingClientRect();
      if (bounds?.width && bounds.height) {
        const viewport = fitSpriteViewport(source.width, source.height, bounds.width, bounds.height);
        setZoom(viewport.zoom);
        setOffsetX(viewport.offsetX);
        setOffsetY(viewport.offsetY);
      }
      setImageRevision((value) => value + 1);
      finish();
    };
    image.onerror = () => {
      if (loadId === spriteImportId.current) setError("Could not decode imported sprite image");
      finish();
    };
    image.src = url;
  };

  const selectProjectSprite = (name: string) => {
    // Switching characters invalidates an in-flight imported image as well as
    // the previous project image. Otherwise its late onload can replace the
    // newly selected character and mark the wrong sprite dirty.
    spriteImportId.current += 1;
    if (spriteImportUrl.current) {
      URL.revokeObjectURL(spriteImportUrl.current);
      spriteImportUrl.current = null;
    }
    setImportedSpriteName(null);
    setWalkPreviewOpen(false);
    setWalkPreviewPlaying(false);
    setWalkSheetMode(false);
    setWalkFrameFocus(false);
    setWalkFramePickerOpen(false);
    setWalkFrameIndex(0);
    setLoading(true);
    imageCanvasRef.current = null;
    imageDataRef.current = null;
    historyRef.current.clear();
    pointerPositions.current.clear();
    activePaintPointer.current = null;
    pendingTouchPaint.current = null;
    lastPaintPixel.current = null;
    activePan.current = null;
    activeTracePan.current = null;
    activeSelection.current = null;
    pinchStart.current = null;
    setSelection(null);
    setSpritePalette([]);
    setExportStatus(null);
    setImageRevision((value) => value + 1);
    setSelectedName(name);
    setTargetName(`${name}_copy`);
    setDirty(false);
    setError(null);
  };

  useEffect(() => () => {
    traceLoadId.current += 1;
    if (traceUrl.current) URL.revokeObjectURL(traceUrl.current);
    spriteImportId.current += 1;
    if (spriteImportUrl.current) URL.revokeObjectURL(spriteImportUrl.current);
  }, []);

  return (
    <div className="sprite-editor-overlay" role="dialog" aria-modal="true" aria-label="Sprite editor">
      <section className="sprite-editor">
        <header className="sprite-editor-header">
          <strong title="Character Sprite Editor">
            <span className="sprite-editor-title-desktop">Character Sprite Editor</span>
            <span className="sprite-editor-title-mobile">Sprites</span>
          </strong>
          <div className="sprite-editor-header-actions">
            <button
              data-action="tools"
              aria-expanded={!controlsCollapsed}
              aria-controls="sprite-editor-controls"
              onClick={() => setControlsCollapsed((collapsed) => {
                const next = !collapsed;
                writePanelPreference(TOOL_PANEL_PREFERENCE, next);
                return next;
              })}
            >
              {controlsCollapsed ? "Tools ▸" : "Tools ▾"}
            </button>
            {controlsCollapsed && (
              <>
                <button
                  type="button"
                  data-action="undo"
                  aria-label="Undo sprite edit"
                  disabled={!historyRef.current.canUndo()}
                  onClick={undoSprite}
                >
                  Undo
                </button>
                <button
                  type="button"
                  data-action="redo"
                  aria-label="Redo sprite edit"
                  disabled={!historyRef.current.canRedo()}
                  onClick={redoSprite}
                >
                  Redo
                </button>
              </>
            )}
            <button data-action="fit" aria-label="Fit sprite to view" onClick={fitSprite}>Fit</button>
            <button data-action="save" disabled={!dirty || saving || loading} onClick={() => void saveSprite().catch(() => {})}
              title={saveMode === "original" ? `Replace ${selectedName}.png` : `Save new copy ${targetName || "(name required)"}.png`}>
              {saving ? "Saving…" : "Save sprite"}
            </button>
            <button type="button" data-action="export" disabled={loading || saving || exporting || (!selectedName && !importedSpriteName)}
              onClick={() => void exportCurrentSprite()}>{exporting ? "Exporting…" : "Export PNG"}</button>
            <button data-action="close" disabled={saving || exporting} onClick={() => void requestClose()}>Close</button>
          </div>
        </header>
        {exportStatus && <span role="status" className="sprite-editor-shortcuts">{exportStatus}</span>}
        {controlsCollapsed && error && <span className="sprite-editor-error" role="alert">{error}</span>}
        {controlsCollapsed && (
          <div className="sprite-editor-quick-tools" role="toolbar" aria-label="Quick sprite editing"
            data-active-panel={mobilePanel}>
            <div className="sprite-editor-mobile-tabs" role="group" aria-label="Sprite mobile workspace">
              {(["draw", "assets", "transform"] as const).map(panel => (
                <button key={panel} type="button" aria-pressed={mobilePanel === panel}
                  onClick={() => setMobilePanel(panel)}>
                  {panel === "draw" ? "Draw" : panel === "assets" ? "Sprites & trace" : "Transform"}
                </button>
              ))}
            </div>
            <div className="sprite-editor-quick-group" role="group" aria-label="Sprite assets" data-mobile-panel="assets">
              {phone ? (
                <button type="button" className="asset-choice" disabled={!selectedName || importedSpriteName !== null || dirty || loading || saving}
                  aria-label={`Choose sprite: ${selectedName}`} onClick={() => setChoosingSprite(true)}>
                  <span className="asset-choice-name">{selectedName || "No sprites"}</span><span aria-hidden="true">▾</span>
                </button>
              ) : (<>
              <input type="search" className="sprite-editor-quick-search"
                aria-label="Quick filter project sprites" placeholder="Find sprite…"
                value={spriteSearch} disabled={loading || saving}
                onChange={(event) => setSpriteSearch(event.currentTarget.value)} />
              <select
                aria-label="Quick select project character sprite"
                value={selectedName}
                disabled={!selectedName || importedSpriteName !== null || dirty || loading || saving}
                onChange={(event) => selectProjectSprite(event.currentTarget.value)}
              >
                {keepSelectedOption && <option value={selectedName}>{selectedName} (current)</option>}
                {filteredNames.map((name) => <option key={name} value={name}>{name}</option>)}
              </select>
              {spriteSearch.trim() && !filteredNames.length && <span role="status">No matching sprites</span>}
              </>)}
              {choosingSprite && (
                <AssetSheet title="Choose a sprite" projectPath={projectPath} names={names} value={selectedName} source={{ folder: "Characters" }}
                  onPick={(name) => { setChoosingSprite(false); if (name !== selectedName) selectProjectSprite(name); }}
                  onClose={() => setChoosingSprite(false)} />
              )}
              <label className={`sprite-editor-quick-import${dirty || saving ? " is-disabled" : ""}`}>
                Import image
                <input
                  type="file"
                  accept="image/*"
                  aria-label="Quick import image as sprite copy"
                  disabled={dirty || saving || listing}
                  onChange={(event) => {
                    const file = event.currentTarget.files?.[0];
                    event.currentTarget.value = "";
                    handleSpriteImport(file);
                  }}
                />
              </label>
            </div>
            <label className="sprite-editor-quick-import" data-mobile-panel="assets">
              Trace image
              <input
                type="file"
                accept="image/*"
                aria-label="Quick import trace overlay"
                onChange={(event) => {
                  const file = event.currentTarget.files?.[0];
                  event.currentTarget.value = "";
                  handleTraceFile(file);
                }}
              />
            </label>
            {importedSpriteName !== null && (
              <label className="sprite-editor-quick-copy-name" data-mobile-panel="assets">
                Copy as
                <input
                  type="text"
                  aria-label="Quick imported sprite copy name"
                  value={targetName}
                  maxLength={128}
                  disabled={saving}
                  onChange={(event) => setTargetName(event.target.value)}
                />
              </label>
            )}
            {importedSpriteName !== null && <button type="button" data-mobile-panel="assets"
              disabled={saving || loading} onClick={discardImportedSprite}>Discard import</button>}
            {traceImage && (
              <button
                type="button"
                data-mobile-panel="assets"
                aria-label="Position trace with touch"
                aria-pressed={positionTraceWithTouch}
                onClick={() => setPositionTraceWithTouch((enabled) => !enabled)}
              >
                {positionTraceWithTouch ? "Trace on" : "Trace"}
              </button>
            )}
            {traceImage && (
              <>
                <label className="sprite-editor-quick-range" data-mobile-panel="assets">
                  Opacity {traceOpacity}%
                  <input
                    type="range"
                    aria-label="Quick trace opacity"
                    min="0"
                    max="100"
                    value={traceOpacity}
                    onChange={(event) => setTraceOpacity(Number(event.target.value))}
                  />
                </label>
                <label className="sprite-editor-quick-range" data-mobile-panel="assets">
                  Scale {traceScale}%
                  <input
                    type="range"
                    aria-label="Quick trace scale"
                    min="25"
                    max="200"
                    value={traceScale}
                    onChange={(event) => setTraceScale(Number(event.target.value))}
                  />
                </label>
                <label className="sprite-editor-quick-range" data-mobile-panel="assets">
                  X {Math.round(traceOffsetX)}
                  <input type="range" aria-label="Quick trace horizontal alignment" min="-100" max="100"
                    value={traceOffsetX} onChange={(event) => setTraceOffsetX(Number(event.target.value))} />
                </label>
                <label className="sprite-editor-quick-range" data-mobile-panel="assets">
                  Y {Math.round(traceOffsetY)}
                  <input type="range" aria-label="Quick trace vertical alignment" min="-100" max="100"
                    value={traceOffsetY} onChange={(event) => setTraceOffsetY(Number(event.target.value))} />
                </label>
                <button type="button" data-mobile-panel="assets" onClick={resetTraceAlignment}>Reset trace</button>
                <button type="button" data-mobile-panel="assets" onClick={removeTrace}>Remove trace</button>
              </>
            )}
            {importedSpriteName === null && (
              <div className="sprite-editor-quick-group" role="group" aria-label="Quick sprite save controls" data-mobile-panel="assets">
                <select aria-label="Quick sprite save mode" value={saveMode} disabled={saving}
                  onChange={(event) => setSaveMode(event.currentTarget.value === "original" ? "original" : "copy")}>
                  <option value="copy">Save copy</option>
                  <option value="original">Replace original</option>
                </select>
                {dirty && <button type="button" disabled={saving || loading}
                  onClick={() => void requestDiscardEdits()}>Discard edits</button>}
                {saveMode === "copy" && <label className="sprite-editor-quick-copy-name">
                  Copy name
                  <input aria-label="Quick sprite copy name" value={targetName} maxLength={128}
                    disabled={saving} onChange={(event) => setTargetName(event.currentTarget.value)} />
                </label>}
              </div>
            )}
            <div className="sprite-editor-quick-group" role="group" aria-label="Sprite tools" data-mobile-panel="draw">
              {([
                ["brush", "Brush"],
                ["eraser", "Erase"],
                ["eyedropper", "Pick"],
                ["fill", "Fill"],
                ["match-fill", "Match fill"],
                ["select", "Select"],
                ["pan", "Pan"],
              ] as [SpriteTool, string][]).map(([name, label]) => (
                <button
                  key={name}
                  type="button"
                  data-tool={name}
                  aria-label={`${label} sprite pixels`}
                  aria-pressed={tool === name}
                  onClick={() => setTool(name)}
                >
                  {label}
                </button>
              ))}
            </div>
            <div className="sprite-editor-quick-group sprite-editor-mirror-options" role="group" aria-label="Sprite drawing guides" data-mobile-panel="draw">
              <label><input type="checkbox" aria-label="Show sprite pixel grid" checked={showPixelGrid}
                onChange={(event) => { const value = event.currentTarget.checked; setShowPixelGrid(value); writePanelPreference(PIXEL_GRID_PREFERENCE, value); }} />Grid</label>
              <label><input type="checkbox" aria-label="Mirror sprite brush horizontally" checked={mirrorHorizontal}
                onChange={(event) => { const value = event.currentTarget.checked; setMirrorHorizontal(value); writePanelPreference(MIRROR_HORIZONTAL_PREFERENCE, value); }} />Mirror ↔</label>
              <label><input type="checkbox" aria-label="Mirror sprite brush vertically" checked={mirrorVertical}
                onChange={(event) => { const value = event.currentTarget.checked; setMirrorVertical(value); writePanelPreference(MIRROR_VERTICAL_PREFERENCE, value); }} />Mirror ↕</label>
            </div>
            <div className="sprite-editor-quick-group sprite-editor-quick-zoom" role="group" aria-label="Sprite zoom controls" data-mobile-panel="draw">
              <button type="button" aria-label="Zoom in" onClick={() => zoomViewportAt(2)}>Zoom +</button>
              <button type="button" aria-label="Zoom out" onClick={() => zoomViewportAt(0.5)}>Zoom −</button>
              <label className="sprite-editor-quick-range">Zoom {Math.round(zoom * 10) / 10}×
                <input type="range" aria-label="Exact sprite zoom" min="1" max="32" step="1"
                  value={zoom} onChange={(event) => setExactZoom(Number(event.currentTarget.value))} />
              </label>
            </div>
            <label className="sprite-editor-quick-color" data-mobile-panel="draw">
              Color
              <input
                type="color"
                aria-label="Quick sprite color"
                value={brushColor}
                onChange={(event) => setBrushColor(event.target.value)}
              />
            </label>
            <label className="sprite-editor-quick-size" data-mobile-panel="draw">
              Size
              <input
                type="range"
                aria-label="Quick brush size"
                min="1"
                max="8"
                value={brushSize}
                onChange={(event) => setBrushSize(Number(event.target.value))}
              />
            </label>
            <div data-mobile-panel="draw" className="sprite-editor-quick-swatches" role="group" aria-label="Quick sprite colors">
              {QUICK_SPRITE_COLORS.map((color) => (
                <button
                  key={color}
                  type="button"
                  aria-label={`Select ${color}`}
                  aria-pressed={brushColor.toLowerCase() === color}
                  style={{ backgroundColor: color }}
                  onClick={() => setBrushColor(color)}
                />
              ))}
            </div>
            <div className="sprite-editor-quick-group" role="group" aria-label="Sprite transform tools" data-mobile-panel="transform">
              <button type="button" disabled={loading || saving} onClick={() => transformSprite("horizontal")}>Flip H</button>
              <button type="button" disabled={loading || saving} onClick={() => transformSprite("vertical")}>Flip V</button>
              <button type="button" disabled={loading || saving} onClick={() => transformSprite("rotate180")}>Rotate 180°</button>
              <button type="button" disabled={loading || saving} onClick={() => transformSprite("clockwise")}>Rotate 90° ↻</button>
              <button type="button" disabled={loading || saving} onClick={() => transformSprite("counterclockwise")}>Rotate 90° ↺</button>
              <button type="button" disabled={loading || saving} onClick={() => transformSprite("lighten")} aria-label="Lighten sprite selection">Lighten +16</button>
              <button type="button" disabled={loading || saving} onClick={() => transformSprite("darken")} aria-label="Darken sprite selection">Darken −16</button>
              <button type="button" disabled={loading || saving} onClick={() => transformSprite("grayscale")} aria-label="Grayscale sprite selection">Grayscale</button>
              <button type="button" disabled={loading || saving} onClick={() => transformSprite("invert")} aria-label="Invert sprite selection colors">Invert colors</button>
              <button type="button" disabled={loading || saving} onClick={() => transformSprite("contrast-up")} aria-label="Increase sprite selection contrast">Contrast +</button>
              <button type="button" disabled={loading || saving} onClick={() => transformSprite("contrast-down")} aria-label="Decrease sprite selection contrast">Contrast −</button>
              <button type="button" disabled={loading || saving} onClick={() => transformSprite("hue-backward")} aria-label="Shift sprite selection hue backward">Hue −30°</button>
              <button type="button" disabled={loading || saving} onClick={() => transformSprite("hue-forward")} aria-label="Shift sprite selection hue forward">Hue +30°</button>
              <label className="sprite-editor-quick-color">Posterize levels ({posterizeLevels})
                <input type="range" aria-label="Posterize channel levels" min={2} max={16} step={1}
                  value={posterizeLevels} disabled={loading || saving}
                  onChange={(event) => setPosterizeLevels(Number(event.currentTarget.value))} />
              </label>
              <button type="button" disabled={loading || saving} onClick={() => transformSprite("posterize")}>Posterize RGB</button>
              <label className="sprite-editor-quick-color">Alpha cutoff ({alphaCutoff})
                <input type="range" aria-label="Alpha transparency cutoff" min={0} max={255} step={1}
                  value={alphaCutoff} disabled={loading || saving}
                  onChange={(event) => setAlphaCutoff(Number(event.currentTarget.value))} />
              </label>
              <button type="button" disabled={loading || saving} onClick={() => transformSprite("alpha-threshold")}>Make alpha binary</button>
              <button type="button" disabled={loading || saving} onClick={refreshSpritePalette}>Extract colors</button>
              <label className="sprite-editor-quick-color">Replace from
                <input type="color" aria-label="Replace source color" value={replaceFrom}
                  onChange={(event) => setReplaceFrom(event.currentTarget.value)} />
              </label>
              <label className="sprite-editor-quick-color">Shade tolerance ({replaceTolerance})
                <input type="range" aria-label="Recolor shade tolerance" min={0} max={64} step={1}
                  value={replaceTolerance} disabled={loading || saving}
                  onChange={(event) => setReplaceTolerance(Number(event.currentTarget.value))} />
              </label>
              <button type="button" disabled={loading || saving} onClick={() => transformSprite("replace")}>Replace color</button>
            </div>
            {spritePalette.length > 0 && <div data-mobile-panel="transform" className="sprite-editor-swatches" role="group" aria-label="Extracted sprite colors">
              {spritePalette.map((color) => <button key={color} type="button" aria-label={`Use sprite color ${color}`}
                aria-pressed={brushColor === color} style={{ backgroundColor: color }}
                onClick={() => setBrushColor(color)} />)}
            </div>}
            <div className="sprite-editor-quick-group" role="group" aria-label="Sprite selection actions" data-mobile-panel="transform">
              <label><input type="checkbox" aria-label="Move selected pixels with selection arrows" checked={moveSelectedPixels} onChange={(event) => setMoveSelectedPixels(event.currentTarget.checked)} />Move pixels</label>
              <label><input type="checkbox" aria-label="Duplicate selected pixels when nudging" checked={duplicateSelectedPixels} disabled={!moveSelectedPixels} onChange={(event) => setDuplicateSelectedPixels(event.currentTarget.checked)} />Duplicate pixels</label>
              <button type="button" disabled={loading || saving} onClick={selectEntireSprite}>Select all</button>
              <button type="button" aria-label="Move sprite selection left" disabled={!selection || loading || saving} onClick={() => nudgeSelection(-1, 0)}>←</button>
              <button type="button" aria-label="Move sprite selection up" disabled={!selection || loading || saving} onClick={() => nudgeSelection(0, -1)}>↑</button>
              <button type="button" aria-label="Move sprite selection down" disabled={!selection || loading || saving} onClick={() => nudgeSelection(0, 1)}>↓</button>
              <button type="button" aria-label="Move sprite selection right" disabled={!selection || loading || saving} onClick={() => nudgeSelection(1, 0)}>→</button>
              <button type="button" disabled={!selection || loading || saving}
                onClick={() => copySelection()}>Copy</button>
              <button type="button" disabled={!selection || loading || saving}
                onClick={() => copySelection(true)}>Cut</button>
              <button type="button" disabled={!selection || !clipboard || loading || saving}
                onClick={() => pasteSelection()}>Paste</button>
              <label><input type="checkbox" aria-label="Preserve destination under transparent clipboard pixels" checked={preserveTransparentPaste} onChange={(event) => setPreserveTransparentPaste(event.currentTarget.checked)} />Transparent pixels keep background</label>
              <button type="button" disabled={!selection}
                onClick={() => setSelection(null)}>Clear</button>
            </div>
          </div>
        )}
        <div className="sprite-editor-walk-frames" role="group" aria-label="RMXP walking sprite sheet frames">
          <label>
            <input type="checkbox" aria-label="Navigate 4 by 4 walking sprite frames"
              disabled={loading || saving || !imageCanvasRef.current
                || !getWalkSpriteFrame(imageCanvasRef.current.width, imageCanvasRef.current.height, 0)}
              checked={walkSheetMode}
              onChange={(event) => {
                if (pointerPositions.current.size > 0 || activePaintPointer.current !== null) return;
                const enabled = event.currentTarget.checked;
                setWalkSheetMode(enabled);
                if (enabled) selectWalkFrame(walkFrameIndex);
                else {
                  setWalkPreviewOpen(false);
                  setWalkPreviewPlaying(false);
                  setWalkFramePickerOpen(false);
                  if (walkFrameFocus) {
                    setWalkFrameFocus(false);
                    setWalkFramePickerOpen(false);
                    setSelection(null);
                    fitViewportOnResize.current = true;
                  }
                }
              }} />
            4×4 walk frames
          </label>
          {walkSheetMode && (
            <>
              <button type="button" aria-pressed={walkFrameFocus} disabled={loading || saving}
                onClick={() => {
                  if (activePaintPointer.current !== null || activeSelection.current !== null || pointerPositions.current.size > 0) return;
                  const source = imageCanvasRef.current;
                  if (!source) return;
                  setWalkFrameFocus(value => !value);
                  fitViewportOnResize.current = true;
                  setSelection(walkFrameFocus ? null : getWalkSpriteFrame(source.width, source.height, walkFrameIndex));
                  setMoveSelectedPixels(false);
                  setTool("brush");
                }}>{walkFrameFocus ? "Whole sheet" : "Focus frame"}</button>
              <button type="button" ref={walkFramePickerButton} aria-expanded={walkFramePickerOpen}
                aria-label="Choose walking frame" disabled={loading || saving}
                onClick={() => setWalkFramePickerOpen(value => !value)}>Frames</button>
              <button type="button" aria-label="Previous walk frame" disabled={loading || saving}
                onClick={() => { const index = stepWalkSpriteFrame(walkFrameIndex, -1); if (index !== null) selectWalkFrame(index); }}>‹</button>
              <select aria-label="Select walking sprite frame" value={walkFrameIndex} disabled={loading || saving}
                onChange={(event) => selectWalkFrame(Number(event.currentTarget.value))}>
                {Array.from({ length: WALK_FRAME_COUNT }, (_, index) => (
                  <option key={index} value={index}>
                    {WALK_FRAME_DIRECTIONS[Math.floor(index / 4)]} · {index % 4 + 1}/4
                  </option>
                ))}
              </select>
              <button type="button" aria-label="Next walk frame" disabled={loading || saving}
                onClick={() => { const index = stepWalkSpriteFrame(walkFrameIndex, 1); if (index !== null) selectWalkFrame(index); }}>›</button>
              <label>Facing
                <select aria-label="Walking sprite facing direction" value={WALK_FRAME_DIRECTIONS[Math.floor(walkFrameIndex / 4)]}
                  disabled={loading || saving}
                  onChange={(event) => {
                    const source = imageCanvasRef.current;
                    if (!source) return;
                    const direction = WALK_FRAME_DIRECTIONS.find(value => value === event.currentTarget.value);
                    if (!direction) return;
                    const frame = getWalkSpriteFrameByDirection(source.width, source.height, direction, walkFrameIndex % 4 + 1);
                    if (frame) selectWalkFrame(frame.index);
                  }}>
                  {WALK_FRAME_DIRECTIONS.map(direction => <option key={direction} value={direction}>{direction}</option>)}
                </select>
              </label>
              <label>Phase
                <select aria-label="Walking sprite animation phase" value={walkFrameIndex % 4 + 1}
                  disabled={loading || saving}
                  onChange={(event) => {
                    const source = imageCanvasRef.current;
                    if (!source) return;
                    const phase = Number(event.currentTarget.value);
                    const direction = WALK_FRAME_DIRECTIONS[Math.floor(walkFrameIndex / 4)];
                    const frame = getWalkSpriteFrameByDirection(source.width, source.height, direction, phase);
                    if (frame) selectWalkFrame(frame.index);
                  }}>
                  {[1, 2, 3, 4].map(phase => <option key={phase} value={phase}>{phase}/4</option>)}
                </select>
              </label>
              <button type="button" aria-label="Previous walking animation phase" disabled={loading || saving}
                onClick={() => { const index = stepWalkSpritePhase(walkFrameIndex, -1); if (index !== null) selectWalkFrame(index); }}>Phase ‹</button>
              <button type="button" aria-label="Next walking animation phase" disabled={loading || saving}
                onClick={() => { const index = stepWalkSpritePhase(walkFrameIndex, 1); if (index !== null) selectWalkFrame(index); }}>Phase ›</button>
              <button type="button" disabled={loading || saving} onClick={copyWalkFrame}>Copy frame</button>
              <button type="button" disabled={!clipboard || loading || saving} onClick={pasteWalkFrame}>Paste frame</button>
              <button type="button" aria-label="Flip selected walking sprite frame horizontally" disabled={loading || saving} onClick={() => flipWalkFrame("horizontal")}>Flip frame ↔</button>
              <button type="button" aria-label="Flip selected walking sprite frame vertically" disabled={loading || saving} onClick={() => flipWalkFrame("vertical")}>Flip frame ↕</button>
              <button type="button" aria-label="Rotate selected walking sprite frame 180 degrees" disabled={loading || saving} onClick={() => flipWalkFrame("rotate180")}>Rotate frame 180°</button>
              <button type="button" aria-label="Rotate selected walking sprite frame clockwise 90 degrees" disabled={loading || saving} onClick={() => rotateWalkFrameQuarter("clockwise")}>Rotate frame 90° ↻</button>
              <button type="button" aria-label="Rotate selected walking sprite frame counterclockwise 90 degrees" disabled={loading || saving} onClick={() => rotateWalkFrameQuarter("counterclockwise")}>Rotate frame 90° ↺</button>
              <button type="button" aria-label="Clear selected walking sprite frame" disabled={loading || saving} onClick={clearWalkFrame}>Clear frame</button>
              <button type="button" aria-expanded={walkPreviewOpen} disabled={loading || saving}
                onClick={() => { setWalkPreviewOpen(!walkPreviewOpen); setWalkPreviewPlaying(false); }}>Walk preview</button>
              {walkPreviewOpen && <div className="sprite-editor-walk-preview" role="group" aria-label="Walking animation preview">
                <canvas ref={walkPreviewRef} role="img" aria-label="Walking frame preview" />
                <button type="button" aria-pressed={walkPreviewPlaying} disabled={loading || saving}
                  onClick={() => setWalkPreviewPlaying(value => !value)}>{walkPreviewPlaying ? "Pause preview" : "Play preview"}</button>
              </div>}
            </>
          )}
        </div>
        <div className="sprite-editor-workspace">
          <aside
            id="sprite-editor-controls"
            className={`sprite-editor-tools${controlsCollapsed ? " is-collapsed" : ""}`}
            hidden={controlsCollapsed}
          >
            {!controlsCollapsed && <div className="sprite-editor-character-picker">
              <label htmlFor="sprite-character-filter">Character</label>
              <input
                id="sprite-character-filter"
                type="search"
                aria-label="Filter project character sprites"
                placeholder="Filter by sprite name"
                value={spriteSearch}
                onChange={(event) => setSpriteSearch(event.target.value)}
              />
              <select
                aria-label="Select project character sprite"
                value={selectedName}
                onChange={(event) => {
                  selectProjectSprite(event.currentTarget.value);
                }}
                disabled={!selectedName || importedSpriteName !== null || dirty || loading || saving}
              >
                {keepSelectedOption && <option value={selectedName}>{selectedName} (current)</option>}
                {filteredNames.map((name) => <option key={name} value={name}>{name}</option>)}
              </select>
              {filteredNames.length === 0 && (
                <span role="status">
                  {names.length === 0
                    ? "No character sprites were found in this project."
                    : `No project sprites match “${spriteSearch.trim()}”.`}
                </span>
              )}
            </div>}
            <label>
              Import image as copy
              <input
                type="file"
                accept="image/*"
                disabled={dirty || saving || listing}
                onChange={(event) => {
                  const file = event.currentTarget.files?.[0];
                  event.currentTarget.value = "";
                  handleSpriteImport(file);
                }}
              />
            </label>
            {importedSpriteName !== null && (
              <div className="sprite-editor-imported-candidate" role="status">
                <span>Imported image: {importedSpriteName} — save as a new copy.</span>
                <button
                  type="button"
                  disabled={saving}
                  onClick={discardImportedSprite}
                >
                  Discard imported image
                </button>
              </div>
            )}
            <div className="sprite-editor-tool-row" role="group" aria-label="Sprite tools">
              {([
                ["brush", "Brush (B)"],
                ["eraser", "Erase (E)"],
                ["eyedropper", "Pick (I)"],
                ["fill", "Fill (G)"],
                ["match-fill", "Match fill"],
                ["select", "Select (S)"],
                ["pan", "Pan (P)"],
              ] as [SpriteTool, string][]).map(([name, label]) => (
                <button key={name} aria-pressed={tool === name} onClick={() => setTool(name)}>{label}</button>
              ))}
            </div>
            <div className="sprite-editor-tool-row sprite-editor-mirror-options" role="group" aria-label="Sprite drawing guides">
              <label><input type="checkbox" aria-label="Show sprite pixel grid" checked={showPixelGrid}
                onChange={(event) => { const value = event.currentTarget.checked; setShowPixelGrid(value); writePanelPreference(PIXEL_GRID_PREFERENCE, value); }} />Grid</label>
              <label><input type="checkbox" aria-label="Mirror sprite brush horizontally" checked={mirrorHorizontal}
                onChange={(event) => { const value = event.currentTarget.checked; setMirrorHorizontal(value); writePanelPreference(MIRROR_HORIZONTAL_PREFERENCE, value); }} />Mirror ↔</label>
              <label><input type="checkbox" aria-label="Mirror sprite brush vertically" checked={mirrorVertical}
                onChange={(event) => { const value = event.currentTarget.checked; setMirrorVertical(value); writePanelPreference(MIRROR_VERTICAL_PREFERENCE, value); }} />Mirror ↕</label>
            </div>
            <div className="sprite-editor-tool-row" role="group" aria-label="Sprite selection actions">
              <label><input type="checkbox" aria-label="Move selected pixels with selection arrows" checked={moveSelectedPixels} onChange={(event) => setMoveSelectedPixels(event.currentTarget.checked)} />Move pixels</label>
              <label><input type="checkbox" aria-label="Duplicate selected pixels when nudging" checked={duplicateSelectedPixels} disabled={!moveSelectedPixels} onChange={(event) => setDuplicateSelectedPixels(event.currentTarget.checked)} />Duplicate pixels</label>
              <button type="button" disabled={loading || saving} onClick={selectEntireSprite}>Select all</button>
              <button type="button" aria-label="Move sprite selection left" disabled={!selection || loading || saving} onClick={() => nudgeSelection(-1, 0)}>←</button>
              <button type="button" aria-label="Move sprite selection up" disabled={!selection || loading || saving} onClick={() => nudgeSelection(0, -1)}>↑</button>
              <button type="button" aria-label="Move sprite selection down" disabled={!selection || loading || saving} onClick={() => nudgeSelection(0, 1)}>↓</button>
              <button type="button" aria-label="Move sprite selection right" disabled={!selection || loading || saving} onClick={() => nudgeSelection(1, 0)}>→</button>
              <button type="button" disabled={!selection || loading || saving}
                onClick={() => copySelection()}>Copy selection</button>
              <button type="button" disabled={!selection || loading || saving}
                onClick={() => copySelection(true)}>Cut selection</button>
              <button type="button" disabled={!selection || !clipboard || loading || saving}
                onClick={() => pasteSelection()}>Paste selection</button>
              <label><input type="checkbox" aria-label="Preserve destination under transparent clipboard pixels" checked={preserveTransparentPaste} onChange={(event) => setPreserveTransparentPaste(event.currentTarget.checked)} />Transparent pixels keep background</label>
              <button type="button" disabled={!selection}
                onClick={() => setSelection(null)}>Clear selection</button>
            </div>
            <div className="sprite-editor-tool-row" role="group" aria-label="Sprite transform tools">
              <button type="button" disabled={loading || saving} onClick={() => transformSprite("horizontal")}>Flip H</button>
              <button type="button" disabled={loading || saving} onClick={() => transformSprite("vertical")}>Flip V</button>
              <button type="button" disabled={loading || saving} onClick={() => transformSprite("rotate180")}>Rotate 180°</button>
              <button type="button" disabled={loading || saving} onClick={() => transformSprite("clockwise")}>Rotate 90° ↻</button>
              <button type="button" disabled={loading || saving} onClick={() => transformSprite("counterclockwise")}>Rotate 90° ↺</button>
              <button type="button" disabled={loading || saving} onClick={refreshSpritePalette}>Extract colors</button>
              <label className="sprite-editor-quick-color">Replace from
                <input type="color" aria-label="Replace source color" value={replaceFrom}
                  onChange={(event) => setReplaceFrom(event.currentTarget.value)} />
              </label>
              <label className="sprite-editor-quick-color">Shade tolerance ({replaceTolerance})
                <input type="range" aria-label="Recolor shade tolerance" min={0} max={64} step={1}
                  value={replaceTolerance} disabled={loading || saving}
                  onChange={(event) => setReplaceTolerance(Number(event.currentTarget.value))} />
              </label>
              <button type="button" disabled={loading || saving} onClick={() => transformSprite("replace")}>Replace color</button>
            </div>
            {spritePalette.length > 0 && <div className="sprite-editor-swatches" role="group" aria-label="Extracted sprite colors">
              {spritePalette.map((color) => <button key={color} type="button" aria-label={`Use sprite color ${color}`}
                aria-pressed={brushColor === color} style={{ backgroundColor: color }}
                onClick={() => setBrushColor(color)} />)}
            </div>}
            {selection && (
              <span role="status" aria-label="Selected sprite pixels">
                Selected {selection.width} × {selection.height} pixels
              </span>
            )}
            {clipboard && (
              <span className="sprite-editor-shortcuts" role="status">
                Clipboard: {clipboard.width} × {clipboard.height} pixels
              </span>
            )}
            <section className="sprite-editor-palette" aria-label="Sprite color palette">
              <button
                className="sprite-editor-panel-toggle"
                aria-expanded={paletteVisible}
                onClick={() => setPaletteVisible((visible) => {
                  const next = !visible;
                  writePanelPreference(PALETTE_PREFERENCE, next);
                  return next;
                })}
              >
                Palette {paletteVisible ? "▾" : "▸"}
              </button>
              {paletteVisible && (
                <div className="sprite-editor-palette-content">
                  <label>
                    Selected color
                    <input type="color" value={brushColor} onChange={(event) => setBrushColor(event.target.value)} />
                  </label>
                  <div className="sprite-editor-swatches" role="group" aria-label="Quick colors">
                    {QUICK_SPRITE_COLORS.map((color) => (
                      <button
                        key={color}
                        type="button"
                        aria-label={`Select ${color}`}
                        aria-pressed={brushColor.toLowerCase() === color}
                        style={{ backgroundColor: color }}
                        onClick={() => setBrushColor(color)}
                      />
                    ))}
                  </div>
                  <label>
                    Brush size: {brushSize}px
                    <input type="range" min="1" max="8" value={brushSize}
                      onChange={(event) => setBrushSize(Number(event.target.value))} />
                  </label>
                </div>
              )}
            </section>
            <div className="sprite-editor-tool-row" role="group" aria-label="Sprite edit history">
              <button disabled={!historyRef.current.canUndo()} onClick={undoSprite}>Undo</button>
              <button disabled={!historyRef.current.canRedo()} onClick={redoSprite}>Redo</button>
            </div>
            <div className="sprite-editor-tool-row">
              <button aria-label="Zoom in" onClick={() => zoomViewportAt(2)}>Zoom +</button>
              <button aria-label="Zoom out" onClick={() => zoomViewportAt(0.5)}>Zoom −</button>
              <label className="sprite-editor-quick-range">Zoom {Math.round(zoom * 10) / 10}×
                <input type="range" aria-label="Exact sprite zoom" min="1" max="32" step="1"
                  value={zoom} onChange={(event) => setExactZoom(Number(event.currentTarget.value))} />
              </label>
            </div>
            <label>
              Trace overlay
              <input
                type="file"
                accept="image/*"
                onChange={(event) => {
                  const file = event.currentTarget.files?.[0];
                  event.currentTarget.value = "";
                  handleTraceFile(file);
                }}
              />
            </label>
            {traceImage && (
              <>
                <button
                  type="button"
                  aria-pressed={positionTraceWithTouch}
                  onClick={() => setPositionTraceWithTouch((enabled) => !enabled)}
                >
                  Position trace with touch
                </button>
                {positionTraceWithTouch && (
                  <span role="status">Drag with one finger; pinch to scale and align the trace.</span>
                )}
                <label>
                  Trace opacity: {traceOpacity}%
                  <input type="range" min="0" max="100" value={traceOpacity}
                    onChange={(event) => setTraceOpacity(Number(event.target.value))} />
                </label>
                <label>
                  Trace scale: {traceScale}%
                  <input type="range" min="25" max="200" value={traceScale}
                    onChange={(event) => setTraceScale(Number(event.target.value))} />
                </label>
                <label>
                  Trace horizontal alignment: {traceOffsetX}
                  <input type="range" min="-100" max="100" value={traceOffsetX}
                    onChange={(event) => setTraceOffsetX(Number(event.target.value))} />
                </label>
                <label>
                  Trace vertical alignment: {traceOffsetY}
                  <input type="range" min="-100" max="100" value={traceOffsetY}
                    onChange={(event) => setTraceOffsetY(Number(event.target.value))} />
                </label>
                <button
                  type="button"
                  aria-label="Reset trace alignment"
                  onClick={resetTraceAlignment}
                >
                  Reset trace alignment
                </button>
                <button onClick={removeTrace}>
                    Remove trace
                  </button>
              </>
            )}
            <div className="sprite-editor-save-mode" role="group" aria-label="Save mode">
              <span>Save mode</span>
              <button
                type="button"
                aria-pressed={saveMode === "copy"}
                onClick={() => setSaveMode("copy")}
              >
                Save as copy (safe default)
              </button>
              <button
                type="button"
                aria-pressed={saveMode === "original"}
                disabled={importedSpriteName !== null}
                onClick={() => setSaveMode("original")}
              >
                Replace original PNG
              </button>
            </div>
            {!controlsCollapsed && saveMode === "copy" && (
              <label>
                Copy name
                <input value={targetName} onChange={(event) => setTargetName(event.target.value)} maxLength={128} />
              </label>
            )}
            {dirty && importedSpriteName === null && !controlsCollapsed && <button type="button"
              disabled={saving || loading} onClick={() => void requestDiscardEdits()}>Discard sprite edits</button>}
            {!controlsCollapsed && loading && <span role="status">Loading sprite…</span>}
            {!controlsCollapsed && dirty && (
              <span className="sprite-editor-dirty">
                {importedSpriteName !== null ? "Unsaved imported sprite" : "Unsaved pixel edits"}
              </span>
            )}
            {error && <span className="sprite-editor-error" role="alert">{error}</span>}
            <span className="sprite-editor-shortcuts">
              B brush · E erase · I pick · G fill · S select · P pan · Ctrl/Cmd+C/X/V copy/cut/paste · Ctrl/Cmd+Z undo · Ctrl/Cmd+Y redo
            </span>
          </aside>
          <div className="sprite-editor-canvas-wrap">
            {controlsCollapsed && (loading || saving || dirty) && (
              <div className="sprite-editor-canvas-status" role="status" aria-live="polite"
                data-state={loading ? "loading" : saving ? "saving" : "dirty"}>
                {loading ? "Loading sprite…" : saving ? "Saving sprite…" :
                  importedSpriteName !== null ? "Unsaved imported sprite" : "Unsaved pixel edits"}
              </div>
            )}
            {walkSheetMode && walkFramePickerOpen && imageCanvasRef.current && !loading && (
              <WalkFramePicker source={imageCanvasRef.current} revision={imageRevision} selected={walkFrameIndex}
                onChoose={index => {
                  selectWalkFrame(index);
                  setWalkFramePickerOpen(false);
                  walkFramePickerButton.current?.focus();
                }}
                onClose={() => { setWalkFramePickerOpen(false); walkFramePickerButton.current?.focus(); }} />
            )}
            <canvas
              ref={canvasRef}
              className="sprite-editor-canvas"
              role="application"
              aria-label="Sprite canvas"
              aria-busy={loading}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerCancel={handlePointerCancel}
              onWheel={handleWheelZoom}
            />
          </div>
        </div>
      </section>
    </div>
  );
}
