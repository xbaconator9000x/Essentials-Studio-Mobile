import type { BaseStats } from "../../../../types/pbsEntityTypes";
import { RadarChart } from "./RadarChart";

// PE v21.1 stat display order: HP, Atk, Def, Spe, SpA, SpD
const STAT_LABELS = ["HP", "Atk", "Def", "Spe", "SpA", "SpD"] as const;
const STAT_KEYS = ["hp", "atk", "def", "spe", "spa", "spd"] as const;

export function StatsTab({ stats, onChange }: { stats: BaseStats; onChange: (s: BaseStats) => void }) {
  const total = Object.values(stats).reduce((a, b) => a + b, 0);
  return (
    <div className="pbs-stats">
      <div>
        <div style={{ display: "flex", flexDirection: "column", gap: 6, marginBottom: 8 }}>
          {STAT_KEYS.map((key, i) => (
            <div key={key} className="pbs-stat-row">
              <span style={{ width: 32, fontSize: 11, fontWeight: 600, color: "var(--color-subtext1)", textAlign: "right" }}>{STAT_LABELS[i]}</span>
              <input
                type="number"
                aria-label={STAT_LABELS[i]}
                min={1}
                max={255}
                value={stats[key]}
                onChange={(e) => onChange({ ...stats, [key]: parseInt(e.target.value, 10) || 0 })}
                style={{ width: 56, padding: "3px 6px", fontSize: 12, border: "1px solid var(--color-surface0)", borderRadius: 3, background: "var(--color-card)", color: "var(--color-text)", textAlign: "center" }}
              />
              <div className="pbs-stat-bar" style={{
                height: 10, borderRadius: 5, overflow: "hidden",
                background: "var(--color-mantle)", width: 120,
              }}>
                <div style={{
                  height: "100%", borderRadius: 5,
                  width: `${Math.min(100, (stats[key] / 255) * 100)}%`,
                  background: stats[key] >= 100 ? "var(--color-green)" : stats[key] >= 60 ? "var(--color-yellow)" : "var(--color-red)",
                }} />
              </div>
            </div>
          ))}
        </div>
        <div className="pbs-stat-total">Total: <strong>{total}</strong></div>
      </div>
      <RadarChart stats={stats} />
    </div>
  );
}
