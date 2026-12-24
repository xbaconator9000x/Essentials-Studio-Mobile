/**
 * Database-editor asset pickers — thin wrappers over the shared AssetPicker that
 * supply the database editor's presentation defaults (styled select, image
 * thumbnail for graphics, no inline audio preview button).
 *
 * The actual logic lives in ../../shared/AssetPicker; this file only sets defaults
 * so the database tabs keep their existing look without changing their call sites.
 */
import { AssetPicker as SharedAssetPicker } from "../../shared/AssetPicker";

/** The database editor's select styling. */
const DB_SELECT_STYLE: React.CSSProperties = {
  padding: "3px 6px",
  fontSize: 12,
  background: "var(--color-crust)",
  border: "1px solid var(--color-surface1)",
  borderRadius: 3,
  color: "var(--color-text)",
};

interface Props {
  projectPath: string;
  /** Asset directory type: "Characters", "Battlers", "Icons", "Animations", or backend key like "tileset" */
  assetType: string;
  value: string;
  onChange: (name: string) => void;
  /** Show a preview thumbnail (only for image assets) */
  showPreview?: boolean;
  /** Allow empty/none selection */
  allowNone?: boolean;
  label?: string;
}

export function AssetPicker({ projectPath, assetType, value, onChange, showPreview = true, allowNone = true, label }: Props) {
  return (
    <SharedAssetPicker
      projectPath={projectPath}
      assetType={assetType}
      value={value}
      onChange={onChange}
      showPreview={showPreview}
      allowNone={allowNone}
      audioPreview={false}
      selectStyle={DB_SELECT_STYLE}
      label={label}
    />
  );
}

/**
 * AudioAssetPicker — same as AssetPicker but for audio folders (BGM, BGS, ME, SE).
 * No preview thumbnail, just the dropdown.
 */
export function AudioAssetPicker({ projectPath, assetType, value, onChange, label }: {
  projectPath: string;
  assetType: string;
  value: string;
  onChange: (name: string) => void;
  label?: string;
}) {
  return (
    <SharedAssetPicker
      projectPath={projectPath}
      assetType={assetType}
      value={value}
      onChange={onChange}
      showPreview={false}
      allowNone={true}
      audioPreview={false}
      selectStyle={DB_SELECT_STYLE}
      label={label}
    />
  );
}
