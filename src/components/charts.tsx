import { useId, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';

/**
 * Small hand-written charts for Helper setup → What helps. Lines: ink for the
 * total, then rose, blue and orange, which differ in lightness as well as hue.
 * Text always uses ink colours, and every value is also reachable in a table.
 */

export const SERIES_COLOURS = ['#23242b', '#b83a6e', '#2f6db5', '#c2571a'] as const;
const BAR_COLOUR = '#b83a6e';
const BASELINE_GREY = '#a7a9b2';

export interface BarDatum {
  label: string;
  value: number;
  /** Drawn in grey: a comparison rather than a tool (e.g. "On their own"). */
  muted?: boolean;
}

/** Horizontal bars, longest first, value at each bar's tip. One series, so no legend. */
export function HBarChart({ data, label, unit }: { data: BarDatum[]; label: string; unit: (n: number) => string }) {
  const max = Math.max(1, ...data.map((d) => d.value));
  return (
    <ol className="hbar" aria-label={label}>
      {data.map((d) => (
        <li key={d.label} className={`hbar-row${d.muted ? ' is-muted' : ''}`}>
          <span className="hbar-label">{d.label}</span>
          <span className="hbar-bar">
            <span
              className="hbar-fill"
              style={{ width: `${(d.value / max) * 100}%`, background: d.muted ? BASELINE_GREY : BAR_COLOUR }}
              title={`${d.label}: ${unit(d.value)}`}
              aria-hidden
            />
          </span>
          <span className="hbar-value">
            {d.value}
            <span className="sr-only"> {unit(d.value)}</span>
          </span>
        </li>
      ))}
    </ol>
  );
}

export interface LineSeries {
  name: string;
  values: number[];
}

const W = 340;
const H = 210;
const M = { top: 12, right: 78, bottom: 30, left: 30 };
const PLOT_W = W - M.left - M.right;
const PLOT_H = H - M.top - M.bottom;
const LABEL_GAP = 14;

function niceMax(n: number): number {
  if (n <= 4) return 4;
  if (n <= 6) return 6;
  if (n <= 8) return 8;
  if (n <= 10) return 10;
  return Math.ceil(n / 5) * 5;
}

/**
 * Lines over time with a legend, direct end labels where they don't collide,
 * and a crosshair readout on pointer or arrow keys. Up to four series.
 */
export function LineChart({
  xLabels,
  series,
  label,
  tableCaption,
}: {
  xLabels: string[];
  series: LineSeries[];
  label: string;
  tableCaption: string;
}) {
  const shown = series.slice(0, SERIES_COLOURS.length);
  const n = xLabels.length;
  const top = niceMax(Math.max(1, ...shown.flatMap((s) => s.values)));
  const ticks = [0, top / 2, top];
  const x = (i: number) => M.left + (n === 1 ? PLOT_W / 2 : (i / (n - 1)) * PLOT_W);
  const y = (v: number) => M.top + PLOT_H - (v / top) * PLOT_H;
  const [active, setActive] = useState<number | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);
  const tooltipId = useId();

  // End labels in priority order (first series first); a label that would
  // collide with one already placed is left to the legend and the readout.
  const endLabels: Array<{ name: string; y: number }> = [];
  for (const s of shown) {
    const ly = y(s.values[n - 1] ?? 0);
    if (endLabels.every((p) => Math.abs(p.y - ly) >= LABEL_GAP)) endLabels.push({ name: s.name, y: ly });
  }

  const indexAt = (clientX: number): number => {
    const svg = svgRef.current;
    if (!svg) return n - 1;
    const rect = svg.getBoundingClientRect();
    const px = ((clientX - rect.left) / rect.width) * W;
    const i = Math.round(((px - M.left) / PLOT_W) * (n - 1));
    return Math.max(0, Math.min(n - 1, i));
  };

  const onPointer = (e: PointerEvent<SVGSVGElement>) => setActive(indexAt(e.clientX));
  const onKey = (e: KeyboardEvent<SVGSVGElement>) => {
    if (e.key === 'ArrowLeft') setActive((a) => Math.max(0, (a ?? n - 1) - 1));
    else if (e.key === 'ArrowRight') setActive((a) => Math.min(n - 1, (a ?? n - 1) + 1));
    else if (e.key === 'Escape') setActive(null);
    else return;
    e.preventDefault();
  };

  const tipLeft = active === null ? 0 : (x(active) / W) * 100;

  return (
    <figure className="line-chart">
      <ul className="chart-legend" aria-label="Lines">
        {shown.map((s, i) => (
          <li key={s.name}>
            <span className="legend-line" style={{ background: SERIES_COLOURS[i] }} aria-hidden />
            {s.name}
          </li>
        ))}
      </ul>
      <div className="line-chart-plot">
        <svg
          ref={svgRef}
          viewBox={`0 0 ${W} ${H}`}
          role="img"
          aria-label={`${label}. Use the left and right arrow keys to read each week.`}
          aria-describedby={active !== null ? tooltipId : undefined}
          tabIndex={0}
          onPointerMove={onPointer}
          onPointerDown={onPointer}
          onPointerLeave={() => setActive(null)}
          onFocus={() => setActive((a) => a ?? n - 1)}
          onBlur={() => setActive(null)}
          onKeyDown={onKey}
        >
          {ticks.map((t) => (
            <g key={t}>
              <line x1={M.left} x2={M.left + PLOT_W} y1={y(t)} y2={y(t)} className="chart-grid" />
              <text x={M.left - 6} y={y(t)} className="chart-tick" textAnchor="end" dominantBaseline="middle">
                {t}
              </text>
            </g>
          ))}
          {xLabels.map((l, i) =>
            i % 2 === (n - 1) % 2 ? (
              <text key={l + i} x={x(i)} y={H - 8} className="chart-tick" textAnchor="middle">
                {l}
              </text>
            ) : null,
          )}
          {active !== null ? <line x1={x(active)} x2={x(active)} y1={M.top} y2={M.top + PLOT_H} className="chart-crosshair" /> : null}
          {shown.map((s, si) => (
            <g key={s.name}>
              <polyline
                points={s.values.map((v, i) => `${x(i)},${y(v)}`).join(' ')}
                fill="none"
                stroke={SERIES_COLOURS[si]}
                strokeWidth={2}
                strokeLinejoin="round"
                strokeLinecap="round"
              />
              <circle cx={x(n - 1)} cy={y(s.values[n - 1] ?? 0)} r={4} fill={SERIES_COLOURS[si]} stroke="#ffffff" strokeWidth={2} />
              {active !== null ? (
                <circle cx={x(active)} cy={y(s.values[active] ?? 0)} r={4} fill={SERIES_COLOURS[si]} stroke="#ffffff" strokeWidth={2} />
              ) : null}
            </g>
          ))}
          {endLabels.map((l) => (
            <text key={l.name} x={x(n - 1) + 9} y={l.y} className="chart-end-label" dominantBaseline="middle">
              {l.name}
            </text>
          ))}
        </svg>
        {active !== null ? (
          <div
            id={tooltipId}
            className={`chart-tooltip${tipLeft > 55 ? ' is-left' : ''}`}
            style={{ left: `${tipLeft}%` }}
            role="status"
          >
            <p className="chart-tooltip-title">Week of {xLabels[active]}</p>
            {shown.map((s, i) => (
              <p key={s.name} className="chart-tooltip-row">
                <span className="legend-line" style={{ background: SERIES_COLOURS[i] }} aria-hidden />
                <strong>{s.values[active] ?? 0}</strong>
                <span>{s.name}</span>
              </p>
            ))}
          </div>
        ) : null}
      </div>
      <details className="chart-table">
        <summary>Show as a table</summary>
        <table>
          <caption>{tableCaption}</caption>
          <thead>
            <tr>
              <th scope="col">Week of</th>
              {shown.map((s) => (
                <th key={s.name} scope="col">
                  {s.name}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {xLabels.map((l, i) => (
              <tr key={l + i}>
                <th scope="row">{l}</th>
                {shown.map((s) => (
                  <td key={s.name}>{s.values[i] ?? 0}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </figure>
  );
}
