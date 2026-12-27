import { useState } from "react";
import { consoleColour, fromHsv, LIMITS, light, toHsv, type Limit } from "../../services/workshop/colours";
import { fromHex, hex } from "../../services/workshop/pixels";
import { keepPalettes, readPalettes } from "../../services/workshop/settings";
import { BottomSheet } from "../shared/BottomSheet";
import { TextPrompt } from "../shared/TextPrompt";

type Used = readonly { colour: number; count: number }[];

/** Hue, saturation and brightness, with each bar showing what it would give. */
export function ColourBars({ colour, limit, onChange }: { colour: number; limit: Limit; onChange: (colour: number) => void }) {
  // Kept apart from the colour, as black and grey have no hue to read back.
  const [bars, setBars] = useState(() => ({ colour, hsv: toHsv(colour) }));
  const [typed, setTyped] = useState<string | null>(null);
  const hsv = bars.colour === colour ? bars.hsv : toHsv(colour);
  const give = (next: [number, number, number]) => {
    const made = fromHsv(...next), given = limit.console ? consoleColour(made) : made;
    setBars({ colour: given, hsv: next });
    onChange(given);
  };
  const [hue, saturation, value] = hsv;
  const rows = [
    ["Hue", 359, `linear-gradient(90deg, ${[0, 60, 120, 180, 240, 300, 359].map((at) => hex(fromHsv(at, 100, 100))).join()})`],
    ["Strength", 100, `linear-gradient(90deg, ${hex(fromHsv(hue, 0, value))}, ${hex(fromHsv(hue, 100, value))})`],
    ["Brightness", 100, `linear-gradient(90deg, #000, ${hex(fromHsv(hue, saturation, 100))})`],
  ] as const;
  return (
    <div className="workshop-bars">
      {rows.map(([name, most, background], index) => (
        <label key={name}><span>{name}</span>
          <input type="range" min={0} max={most} value={hsv[index]} style={{ background }}
            onChange={(event) => { const next = [...hsv] as [number, number, number]; next[index] = Number(event.target.value); give(next); }} /></label>
      ))}
      <label className="workshop-code"><span>Code</span>
        <input type="text" value={typed ?? hex(colour)} autoCapitalize="none" autoCorrect="off" spellCheck={false} maxLength={7}
          onChange={(event) => { setTyped(event.target.value); const given = fromHex(event.target.value); if (given !== null) onChange(limit.console ? consoleColour(given) : given); }}
          onBlur={() => setTyped(null)} />
        <i style={{ background: hex(colour) }} /></label>
    </div>
  );
}

/** Everything about the colours of a drawing: mixing, changing one everywhere, limits, and palettes to keep. */
export function ColourSheet({ colour, used, kept, limit, slips, onColour, onChangeEverywhere, onLimit, onFit, onTidy, onKept, onClose }: {
  colour: number;
  used: Used;
  /** Colours put aside that nothing is drawn in yet. */
  kept: readonly number[];
  limit: Limit;
  /** How many colours look like slips. */
  slips: number;
  onColour: (colour: number) => void;
  onChangeEverywhere: (from: number, to: number) => void;
  onLimit: (id: string) => void;
  onFit: () => void;
  onTidy: () => void;
  onKept: (colours: number[]) => void;
  onClose: () => void;
}) {
  const [from, setFrom] = useState(colour);
  const [palettes, setPalettes] = useState(readPalettes);
  const [naming, setNaming] = useState(false);
  const count = used.find((one) => one.colour === from)?.count ?? 0;
  const all = [...new Set([...used.map((one) => one.colour), ...kept])].sort((a, b) => light(a) - light(b));
  const over = used.length > limit.colours, off = limit.console && used.some((one) => consoleColour(one.colour) !== one.colour);
  const store = (next: typeof palettes) => { setPalettes(next); keepPalettes(next); };
  return (
    <BottomSheet plain title="Colours" onClose={onClose}>
      <div className="workshop-swatches" role="group" aria-label="Colours in this drawing">
        {all.slice(0, 256).map((one) => (
          <button key={one} type="button" aria-label={`Use ${hex(one)}`} aria-pressed={one === colour} style={{ background: hex(one) }} onClick={() => { setFrom(one); onColour(one); }} />
        ))}
        {!all.length && <p>Nothing drawn yet. Mix a colour below.</p>}
      </div>
      <ColourBars colour={colour} limit={limit} onChange={onColour} />
      <div className="workshop-pair">
        <button type="button" disabled={all.includes(colour)} onClick={() => { onKept([...kept, colour]); setFrom(colour); }}>Keep this colour</button>
        <button type="button" disabled={!count || from === colour} onClick={() => { onChangeEverywhere(from, colour); setFrom(colour); }}>
          {count && from !== colour ? <>Change <i style={{ background: hex(from) }} /> to <i style={{ background: hex(colour) }} /></> : "Change everywhere"}</button>
      </div>

      <h3>Limit</h3>
      <div className="workshop-options" role="group" aria-label="Colour limit">
        {LIMITS.map(({ id, name }) => <button key={id} type="button" aria-pressed={id === limit.id} onClick={() => onLimit(id)}>{name}</button>)}
      </div>
      <p className={`workshop-count${over ? " is-over" : ""}`} role="status">
        {limit.colours === Infinity ? `${used.length.toLocaleString()} ${used.length === 1 ? "colour" : "colours"} used.` : `${used.length.toLocaleString()} of ${limit.colours} colours used, besides see-through.`}
        {off && !over && " Some are not colours the console can show."}</p>
      {(over || off) && <button type="button" className="workshop-wide is-main" onClick={onFit}>{over ? `Bring it down to ${limit.colours} colours` : "Use the console’s colours"}</button>}
      {slips > 0 && <button type="button" className="workshop-wide" onClick={onTidy}>Tidy {slips === 1 ? "1 stray colour" : `${slips} stray colours`}</button>}

      <h3>Palettes you keep</h3>
      {palettes.map((palette, index) => (
        <div key={palette.name} className="workshop-palette">
          <button type="button" aria-label={`Use the palette ${palette.name}`} onClick={() => { onKept([...new Set([...kept, ...palette.colours])]); }}>
            <strong>{palette.name}</strong><span>{palette.colours.map((one) => <i key={one} style={{ background: hex(one) }} />)}</span></button>
          <button type="button" aria-label={`Delete the palette ${palette.name}`} onClick={() => store(palettes.filter((_, at) => at !== index))}>×</button>
        </div>
      ))}
      <button type="button" className="workshop-wide" disabled={!all.length || all.length > 64} onClick={() => setNaming(true)}>Keep this drawing’s palette</button>
      {naming && <TextPrompt title="Keep this palette" label="Name" value="" action="Keep" onClose={() => setNaming(false)} onSubmit={(name) => {
        store([...palettes.filter((one) => one.name !== name), { name, colours: all }]);
        setNaming(false);
      }} />}
    </BottomSheet>
  );
}

/** The shiny: what each colour of the drawing turns into. */
export function ShinySheet({ used, swaps, limit, onChange, onClose }: {
  used: Used; swaps: ReadonlyMap<number, number>; limit: Limit; onChange: (swaps: Map<number, number>) => void; onClose: () => void;
}) {
  const [from, setFrom] = useState<number | null>(null);
  const [turned, setTurned] = useState(0);
  const change = (colour: number, to: number) => { const next = new Map(swaps); if (to === colour) next.delete(colour); else next.set(colour, to); onChange(next); };
  const turnAll = (hue: number) => {
    setTurned(hue);
    const next = new Map<number, number>();
    for (const { colour } of used) {
      const [h, s, v] = toHsv(colour), made = fromHsv((h + hue) % 360, s, v), to = limit.console ? consoleColour(made) : made;
      if (s && to !== colour) next.set(colour, to);
    }
    onChange(next);
  };
  return (
    <BottomSheet plain title="Shiny colours" onClose={onClose}>
      <p className="workshop-about">Choose a colour, then what it is in the shiny. Whatever you draw is drawn in both.</p>
      <div className="workshop-swatches is-pairs" role="group" aria-label="Normal and shiny colours">
        {used.slice(0, 256).map(({ colour }) => {
          const to = swaps.get(colour) ?? colour;
          return <button key={colour} type="button" aria-label={`${hex(colour)} becomes ${hex(to)}`} aria-pressed={colour === from}
            style={{ background: `linear-gradient(135deg, ${hex(colour)} 50%, ${hex(to)} 50%)` }} onClick={() => setFrom(colour)} />;
        })}
      </div>
      {from !== null && <>
        <ColourBars key={from} colour={swaps.get(from) ?? from} limit={limit} onChange={(to) => change(from, to)} />
        <button type="button" className="workshop-wide" disabled={!swaps.has(from)} onClick={() => change(from, from)}>Same as normal</button>
      </>}
      <label className="workshop-slider"><span>Turn every colour</span><input type="range" min={0} max={355} step={5} value={turned} onChange={(event) => turnAll(Number(event.target.value))} /></label>
    </BottomSheet>
  );
}
