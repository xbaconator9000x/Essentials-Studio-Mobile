import { useState } from "react";
import { isFixed, isTimed, scaleParticle, shiftParticle, valueOf, withValue, type Particle } from "../../../services/battleAnimation";
import { Choice, Row } from "../../EventMaker/fields";
import { AssetSheet } from "../../shared/AssetSheet";
import { BottomSheet } from "../../shared/BottomSheet";

/** What can be done to one thing in an animation without a timeline. */
export function ParticleSheet({ projectPath, particle, fps, pictures, onChange, onCopy, onRemove, onClose }: {
  projectPath: string; particle: Particle; fps: number; pictures: readonly string[];
  onChange: (particle: Particle) => void; onCopy: () => void; onRemove: () => void; onClose: () => void;
}) {
  const [picking, setPicking] = useState(false);
  const fixed = isFixed(particle), graphic = valueOf(particle.fields, "Graphic") ?? "", own = !/^(USER|TARGET)/.test(graphic);
  const first = Math.min(...particle.fields.filter(({ key }) => isTimed(key)).map(({ value }) => parseInt(value, 10) || 0));
  return (
    <BottomSheet title={particle.name} plain onClose={onClose}>
      <div className="animation-part">
        {!fixed && own && <Row label="Picture"><Choice value={graphic} empty="Choose a picture" onClick={() => setPicking(true)} /></Row>}
        {Number.isFinite(first) && (
          <Row label={`Begins at frame ${first}, after ${(first / fps).toFixed(2).replace(/0$/, "")} seconds`}>
            <div className="animations-buttons">
              <button type="button" disabled={first === 0} onClick={() => onChange(shiftParticle(particle, -1))}>Sooner</button>
              <button type="button" onClick={() => onChange(shiftParticle(particle, 1))}>Later</button>
            </div>
          </Row>
        )}
        {Number.isFinite(first) && (
          <Row label="Size">
            <div className="animations-buttons">
              <button type="button" onClick={() => onChange(scaleParticle(particle, 0.8))}>Smaller</button>
              <button type="button" onClick={() => onChange(scaleParticle(particle, 1.25))}>Bigger</button>
            </div>
          </Row>
        )}
        {!fixed && (
          <div className="animations-buttons">
            <button type="button" onClick={onCopy}>Make a copy</button>
            <button type="button" className="is-danger" onClick={onRemove}>Remove</button>
          </div>
        )}
      </div>
      {picking && (
        <AssetSheet title="Picture" projectPath={projectPath} names={pictures} value={graphic} source={{ folder: "Battle animations" }} onClose={() => setPicking(false)}
          onPick={(name) => { onChange({ ...particle, fields: withValue(particle.fields, "Graphic", name) }); setPicking(false); }} />
      )}
    </BottomSheet>
  );
}
