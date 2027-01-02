import { useState } from "react";
import { PICTURE_FILES } from "../../services/assets";
import type { Area } from "../../services/workshop/pixels";
import { addLayer, mergeDown, moveLayer, removeLayer, type Picture } from "../../services/workshop/picture";
import type { Pixels } from "../../services/pokemonArt";
import { DIRECTIONS, frameArea, frameName, type Frames, type Kind } from "../../services/workshop/kinds";
import type { Settings } from "../../services/workshop/settings";
import { BottomSheet } from "../shared/BottomSheet";
import { TextPrompt } from "../shared/TextPrompt";
import type { Trace } from "./WorkshopCanvas";
import { Thumb } from "./Thumb";

const FileButton = ({ children, onFile }: { children: string; onFile: (file: File) => void }) => (
  <label className="workshop-file">{children}<input type="file" accept={PICTURE_FILES} aria-label={children} onChange={(event) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (file) onFile(file);
  }} /></label>
);
const Switch = ({ label, about, on, onChange }: { label: string; about?: string; on: boolean; onChange: (on: boolean) => void }) => (
  <label className="workshop-switch"><span>{label}{about && <small>{about}</small>}</span><input type="checkbox" checked={on} onChange={(event) => onChange(event.target.checked)} /></label>
);

export function LayerSheet({ picture, onChange, onFile, onClose }: {
  picture: Picture; onChange: (picture: Picture) => void; onFile: (file: File) => void; onClose: () => void;
}) {
  const [naming, setNaming] = useState<string | null>(null);
  const at = picture.layers.findIndex(({ id }) => id === picture.active);
  const active = picture.layers[at];
  const set = (id: string, part: { name?: string; visible?: boolean }) => onChange({ ...picture, layers: picture.layers.map((layer) => layer.id === id ? { ...layer, ...part } : layer) });
  return (
    <BottomSheet title="Layers" onClose={onClose}>
      <div className="workshop-layers">
        {[...picture.layers].reverse().map((layer) => (
          <div key={layer.id} className={layer.id === picture.active ? "is-active" : ""}>
            <button type="button" aria-pressed={layer.id === picture.active} onClick={() => onChange({ ...picture, active: layer.id })}><Thumb image={layer.image} /><span>{layer.name}</span></button>
            <button type="button" aria-pressed={layer.visible} aria-label={`Show ${layer.name}`} onClick={() => set(layer.id, { visible: !layer.visible })}>
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d={layer.visible ? "M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z" : "M4 4l16 16M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"} /></svg></button>
          </div>
        ))}
      </div>
      <div className="workshop-grid">
        <button type="button" onClick={() => onChange(addLayer(picture))}>New layer</button>
        <button type="button" onClick={() => onChange(addLayer(picture, active.image))}>Copy layer</button>
        <button type="button" disabled={at === picture.layers.length - 1} onClick={() => onChange(moveLayer(picture, active.id, 1))}>Move up</button>
        <button type="button" disabled={at < 1} onClick={() => onChange(moveLayer(picture, active.id, -1))}>Move down</button>
        <button type="button" disabled={at < 1} onClick={() => onChange(mergeDown(picture, active.id))}>Join to below</button>
        <button type="button" onClick={() => setNaming(active.id)}>Rename</button>
        <FileButton onFile={onFile}>Add a picture</FileButton>
        <button type="button" className="is-danger" disabled={picture.layers.length < 2} onClick={() => onChange(removeLayer(picture, active.id))}>Delete</button>
      </div>
      <p className="workshop-about">The game gets one picture. Your layers are kept on this device.</p>
      {naming && <TextPrompt title="Rename layer" label="Name" value={active.name} action="Rename" onClose={() => setNaming(null)} onSubmit={(name) => { set(naming, { name }); setNaming(null); }} />}
    </BottomSheet>
  );
}

export function GuideSheet({ settings, mirror, trace, hasFrames, onSettings, onMirror, onTrace, onTraceFile, onClose }: {
  settings: Settings; mirror: { across: boolean; down: boolean }; trace: Trace | null; hasFrames: boolean;
  onSettings: (settings: Settings) => void; onMirror: (mirror: { across: boolean; down: boolean }) => void;
  onTrace: (trace: Trace | null) => void; onTraceFile: (file: File) => void; onClose: () => void;
}) {
  const bar = (label: string, key: "strength" | "size" | "x" | "y", least: number, most: number) => trace && (
    <label className="workshop-slider"><span>{label}</span><input type="range" min={least} max={most} step={0.01} value={trace[key]} onChange={(event) => onTrace({ ...trace, [key]: Number(event.target.value) })} /></label>
  );
  return (
    <BottomSheet plain title="Guides" onClose={onClose}>
      <Switch label="Draw with a pointer" about="Move it with one finger and hold Draw with another." on={settings.pointer} onChange={(pointer) => onSettings({ ...settings, pointer })} />
      <Switch label="Mirror left and right" on={mirror.across} onChange={(across) => onMirror({ ...mirror, across })} />
      <Switch label="Mirror top and bottom" on={mirror.down} onChange={(down) => onMirror({ ...mirror, down })} />
      <Switch label="Grid" on={settings.grid} onChange={(grid) => onSettings({ ...settings, grid })} />
      {hasFrames && <Switch label="Show the step before" about="Shows it behind the one you're drawing." on={settings.ghost} onChange={(ghost) => onSettings({ ...settings, ghost })} />}
      <h3>Trace a picture</h3>
      <div className="workshop-pair">
        <FileButton onFile={onTraceFile}>{trace ? "Choose another" : "Choose a picture"}</FileButton>
        {trace && <button type="button" onClick={() => onTrace(null)}>Take it away</button>}
      </div>
      {bar("Strength", "strength", 0.05, 1)}{bar("Size", "size", 0.25, 3)}{bar("Left and right", "x", -1, 1)}{bar("Up and down", "y", -1, 1)}
      {!trace && <p className="workshop-about">It lies under your drawing while you work, and is never saved with it.</p>}
    </BottomSheet>
  );
}

export type Change = "across" | "down" | "right" | "left" | "outline" | "nudge-left" | "nudge-right" | "nudge-up" | "nudge-down" | "copy" | "paste" | "clear" | "before" | "mirror-left";
export interface Tint { hue: number; saturation: number; value: number }

export function EditSheet({ where, square, hasFrames, walking, canPaste, onDo, onTint, onSize, onClose }: {
  /** What the changes are made to, such as "Left 2". */
  where: string; square: boolean; hasFrames: boolean; walking: boolean; canPaste: boolean;
  onDo: (change: Change) => void; onTint: (tint: Tint | null, done?: boolean) => void; onSize: () => void; onClose: () => void;
}) {
  const [tint, setTint] = useState<Tint>({ hue: 0, saturation: 0, value: 0 });
  const changed = tint.hue !== 0 || tint.saturation !== 0 || tint.value !== 0;
  const close = () => { onTint(null); onClose(); };
  const button = (change: Change, label: string, off = false) => <button key={change} type="button" disabled={off} onClick={() => { onTint(null); setTint({ hue: 0, saturation: 0, value: 0 }); onDo(change); }}>{label}</button>;
  return (
    <BottomSheet plain title={`Edit ${where}`} onClose={close}>
      <div className="workshop-grid">
        {button("across", "Flip left to right")}{button("down", "Flip top to bottom")}
        {button("left", "Turn left", !square)}{button("right", "Turn right", !square)}
        {button("copy", "Copy")}{button("paste", "Paste", !canPaste)}
        {hasFrames && button("before", "Copy the step before")}
        {walking && button("mirror-left", "Make Right from Left")}
        {button("outline", "Outline it")}{button("clear", "Clear")}
      </div>
      <h3>Move it</h3>
      <div className="workshop-nudge">{button("nudge-left", "←")}{button("nudge-up", "↑")}{button("nudge-down", "↓")}{button("nudge-right", "→")}</div>
      <h3>Colours</h3>
      {([["hue", "Hue", 180], ["saturation", "Strength", 100], ["value", "Brightness", 100]] as const).map(([key, label, most]) => (
        <label key={key} className="workshop-slider"><span>{label}</span><input type="range" min={-most} max={most} value={tint[key]} onChange={(event) => { const next = { ...tint, [key]: Number(event.target.value) }; setTint(next); onTint(next); }} /></label>
      ))}
      <div className="workshop-pair">
        <button type="button" disabled={!changed} onClick={() => { setTint({ hue: 0, saturation: 0, value: 0 }); onTint(null); }}>Put back</button>
        <button type="button" className="is-main" disabled={!changed} onClick={() => { onTint(tint, true); setTint({ hue: 0, saturation: 0, value: 0 }); }}>Use these colours</button>
      </div>
      <button type="button" className="workshop-wide" onClick={() => { onTint(null); onSize(); }}>Change the size of the picture</button>
    </BottomSheet>
  );
}

export function SizeSheet({ picture, scale, kind, needs, onUse, onClose }: {
  /** Where in the picture something is drawn. */
  needs: Area | null;
  picture: Picture; scale: number; kind: Kind; onUse: (width: number, height: number, scale: number) => void; onClose: () => void;
}) {
  const [size, setSize] = useState({ width: String(picture.width), height: String(picture.height) });
  const [doubled, setDoubled] = useState(scale === 2);
  const width = Number(size.width), height = Number(size.height), by = doubled ? 2 : 1;
  const wrong = ![width, height].every((side) => Number.isInteger(side) && side > 0 && side * by <= 16384) ? "Use whole numbers, up to 16,384 pixels a side in the game."
    : width % kind.frames.across || height % kind.frames.down ? `It has ${kind.frames.across} steps across and ${kind.frames.down} down, so it has to divide by those.` : null;
  // One of another scale changes size along with its paper, so it always fits.
  const left = Math.floor((width - picture.width) / 2), up = height - picture.height;
  const cuts = !wrong && by === scale && needs !== null && (needs.x + left < 0 || needs.y + up < 0 || needs.x + needs.width + left > width);
  return (
    <BottomSheet title="Size" onClose={onClose}>
      {kind.sizes.length > 1 && <div className="workshop-options" role="group" aria-label="Usual sizes">{kind.sizes.map(([w, h, name]) => (
        <button key={name} type="button" aria-pressed={w === width && h === height} onClick={() => setSize({ width: String(w), height: String(h) })}>{name}</button>))}</div>}
      <div className="workshop-pair">
        {(["width", "height"] as const).map((key) => <label key={key} className="workshop-field"><span>{key === "width" ? "Width" : "Height"}</span>
          <input type="number" inputMode="numeric" min={1} value={size[key]} onChange={(event) => setSize({ ...size, [key]: event.target.value })} /></label>)}
      </div>
      <Switch label="Doubled in the game" about="Essentials shows pixel art at twice its size. Turn this off to draw every pixel of the file." on={doubled} onChange={(on) => {
        setDoubled(on);
        const times = on ? 0.5 : 2;
        if (on !== doubled) setSize({ width: String(Math.round(width * times) || size.width), height: String(Math.round(height * times) || size.height) });
      }} />
      <p className="workshop-about" role={wrong ? "alert" : undefined}>{wrong ?? `The file is ${width * by} by ${height * by}. The drawing keeps its feet: room is added or taken at the top and sides.`}{cuts && <strong> This cuts off part of the drawing.</strong>}</p>
      <button type="button" className="workshop-wide is-main" disabled={wrong !== null} onClick={() => onUse(width, height, by)}>Use this size</button>
    </BottomSheet>
  );
}

export function FileSheet({ path, about, busy, onCopy, onSend, onReload, onClose }: {
  path: string; about: string; busy: boolean; onCopy?: () => void; onSend: () => void; onReload?: () => void; onClose: () => void;
}) {
  return (
    <BottomSheet title={path.slice(path.lastIndexOf("/") + 1)} onClose={onClose}>
      <p className="workshop-about">{about}</p>
      <div className="workshop-grid">
        {onCopy && <button type="button" disabled={busy} onClick={onCopy}>Save a copy</button>}
        <button type="button" disabled={busy} onClick={onSend}>Save to my files</button>
        {onReload && <button type="button" className="is-danger" disabled={busy} onClick={onReload}>Go back to the game’s</button>}
      </div>
    </BottomSheet>
  );
}

/** Every step of a picture at once, a row for each way it faces. */
export function FrameSheet({ image, frames, frame, onChoose, onClose }: {
  image: Pixels; frames: Frames; frame: number | null; onChoose: (frame: number | null) => void; onClose: () => void;
}) {
  const walking = frames.down === 4 && frames.across === 4;
  return (
    <BottomSheet title="Choose a step" onClose={onClose}>
      <button type="button" className="workshop-wide" aria-pressed={frame === null} onClick={() => onChoose(null)}>Work on all of them</button>
      <div className="workshop-poses">
        {Array.from({ length: frames.down }, (_, row) => (
          <div key={row}>
            {walking && <span>{DIRECTIONS[row]}</span>}
            {Array.from({ length: frames.across }, (_, column) => {
              const index = row * frames.across + column;
              return <button key={index} type="button" aria-label={frameName(index, frames)} aria-pressed={frame === index} onClick={() => onChoose(index)}><Thumb image={image} area={frameArea(index, frames, image.width, image.height)} /></button>;
            })}
          </div>
        ))}
      </div>
    </BottomSheet>
  );
}
