"use client";
import { useId, useState } from "react";

export type ViewerLayer = { key: string; label: string; hint?: string; slot: number; text: string };

/** Plain pictograms drawn for the Atlas. They stand for ideas, not for real equipment, buildings or badges. */
function Glyph({ k }: { k: string }) {
  const p = { fill: "none", stroke: "var(--fg)", strokeWidth: 2.2, strokeLinecap: "round" as const, strokeLinejoin: "round" as const };
  switch (k) {
    case "reporting": case "reports": return <g {...p}><path d="M-14 -10h28a4 4 0 0 1 4 4v10a4 4 0 0 1-4 4h-18l-8 7v-7h-2a4 4 0 0 1-4-4v-10a4 4 0 0 1 4-4z" /><path d="M-9 -3h18M-9 3h11" /></g>;
    case "coordination": case "participation": return <g {...p}><circle cx="0" cy="-8" r="5" /><circle cx="-14" cy="8" r="5" /><circle cx="14" cy="8" r="5" /><path d="M-3 -4l-8 8M3 -4l8 8M-9 8h18" /></g>;
    case "delivery": case "incident": return <g {...p}><path d="M-16 2l8 0 5-10 6 18 5-12 3 4h5" /></g>;
    case "documentation": case "outcome": return <g {...p}><path d="M-10 -13h14l7 7v19h-21z" /><path d="M4 -13v7h7M-5 0h10M-5 6h10" /></g>;
    default: return <g {...p}><path d="M-13 -2a13 13 0 0 1 24-6M13 2a13 13 0 0 1-24 6" /><path d="M12 -15v8h-8M-12 15v-8h8" /></g>;
  }
}

/**
 * An exploded view: each plate is one layer of the same record or service. Plates can be hidden to look underneath.
 * The list beside the drawing carries the same text, so nothing depends on seeing or using the drawing.
 */
export function LayeredRecordViewer({ title, layers }: { title: string; layers: ViewerLayer[] }) {
  const [on, setOn] = useState<Record<string, boolean>>(() => Object.fromEntries(layers.map((l) => [l.key, true])));
  const [focus, setFocus] = useState<string>(layers[0]?.key ?? "");
  const id = useId();
  const shown = layers.filter((l) => on[l.key]);
  const gap = 66, h = 96 + gap * Math.max(0, layers.length - 1) + 20;
  return (
    <div className="grid gap-4 md:grid-cols-[minmax(0,300px)_minmax(0,1fr)]">
      <svg viewBox={`0 0 320 ${h}`} role="img" aria-labelledby={`${id}-t ${id}-d`} className="w-full max-w-[340px]">
        <title id={`${id}-t`}>{`${title}: exploded view`}</title>
        <desc id={`${id}-d`}>{`${shown.length ? `Visible layers from top to bottom: ${shown.map((l) => l.label).join(", ")}.` : "All layers are hidden."} The list next to the drawing explains each one.`}</desc>
        <line x1="160" x2="160" y1="40" y2={h - 30} stroke="var(--muted)" strokeDasharray="3 5" />
        {[...layers].map((l, i) => ({ l, i })).reverse().map(({ l, i }) => {
          const y = 48 + i * gap, active = focus === l.key;
          return (
            <g key={l.key} transform={`translate(160 ${y})`} opacity={on[l.key] ? 1 : 0.12} onClick={() => setFocus(l.key)} style={{ cursor: "pointer" }}>
              <path d="M0 -38 L140 0 L0 38 L-140 0 Z" fill="var(--surface)" />
              <path d="M0 -38 L140 0 L0 38 L-140 0 Z" fill={`var(--series-${l.slot})`} fillOpacity={active ? 0.34 : 0.16} stroke={`var(--series-${l.slot})`} strokeWidth={active ? 3 : 1.5} />
              <path d="M-140 0 L0 38 L140 0 L140 6 L0 44 L-140 6 Z" fill={`var(--series-${l.slot})`} fillOpacity="0.55" />
              <Glyph k={l.key} />
            </g>
          );
        })}
      </svg>
      <ol className="space-y-2">
        {layers.map((l) => (
          <li key={l.key} className={`rounded-md border p-3 ${focus === l.key ? "border-accent bg-accent-soft" : "border-line bg-surface"}`}>
            <div className="flex flex-wrap items-center gap-2">
              <span aria-hidden className="inline-block h-3 w-3 rounded-sm" style={{ background: `var(--series-${l.slot})` }} />
              <button type="button" className="min-h-6 text-sm font-semibold hover:underline" aria-pressed={focus === l.key} onClick={() => setFocus(l.key)}>{l.label}</button>
              {l.hint && <span className="text-xs text-muted">{l.hint}</span>}
              <label className="no-print ml-auto inline-flex min-h-6 items-center gap-1.5 text-xs text-muted"><input type="checkbox" checked={on[l.key]} onChange={(e) => setOn((s) => ({ ...s, [l.key]: e.target.checked }))} />Show<span className="sr-only"> {l.label} layer</span></label>
            </div>
            {on[l.key] ? <p className="mt-1 text-sm">{l.text}</p> : <p className="mt-1 text-xs text-muted">Hidden</p>}
          </li>
        ))}
      </ol>
    </div>
  );
}
