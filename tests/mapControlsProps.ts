import { vi } from "vitest";
import type { MapToolbarProps } from "../src/components/MapEditor/MapToolbar";

/** Everything a map toolbar needs, with a spy for each action. */
export function mapControlProps(overrides: Partial<MapToolbarProps> = {}) {
  return {
    paintTool: "pencil" as const, setPaintTool: vi.fn(), tileClipboard: null, selectedLayer: 0, setSelectedLayer: vi.fn(),
    showLayers: [true, true, true] as [boolean, boolean, boolean], onToggleLayerVisibility: vi.fn(),
    showGrid: true, setShowGrid: vi.fn(), zoom: 1, setZoom: vi.fn(), onUndo: vi.fn(), onRedo: vi.fn(),
    canCopyTiles: false, canPasteTiles: false, onCopyTiles: vi.fn(), canClearTiles: false, onClearTiles: vi.fn(),
    canTranslateTiles: false, onTranslateTiles: vi.fn(), onMirrorSelectedTiles: vi.fn(), onSwapSelectedLayers: vi.fn(),
    onCopySelectedTilesToLayer: vi.fn(), onPasteTiles: vi.fn(), preserveEmptyPaste: true, onPreserveEmptyPasteChange: vi.fn(),
    showEventPins: true, setShowEventPins: vi.fn(), showCollisionOverlay: false, setShowCollisionOverlay: vi.fn(),
    paletteVisible: false, onTogglePalette: vi.fn(), eventCount: 3, eventListVisible: false, onToggleEventList: vi.fn(),
    canCreateEvent: true, canPasteEvent: true, onToggleEventPlacement: vi.fn(), onFitMap: vi.fn(), onToggleNavigator: vi.fn(),
    ...overrides,
  } satisfies MapToolbarProps;
}
export const selection = { canCopyTiles: true, canClearTiles: true, canTranslateTiles: true, paintTool: "select" as const };
