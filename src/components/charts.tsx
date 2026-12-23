import { LOCALE } from '../lib/schedule';

/**
 * Small hand-written charts for Helper setup → What helps. One colour, as each
 * chart shows one thing, and every number is written out beside its bar.
 */

export interface BarDatum {
  label: string;
  value: number;
  /** Drawn in grey: a comparison rather than a tool (e.g. "On their own"). */
  muted?: boolean;
}

/** Horizontal bars, longest first, each with its number. */
export function HBarChart({ data, label, unit }: { data: BarDatum[]; label: string; unit: (n: number) => string }) {
  const max = Math.max(1, ...data.map((d) => d.value));
  return (
    <ol className="hbar" aria-label={label}>
      {data.map((d) => (
        <li key={d.label} className={`hbar-row${d.muted ? ' is-muted' : ''}`}>
          <span className="hbar-label">{d.label}</span>
          <span className="hbar-bar" title={`${d.label}: ${unit(d.value)}`} aria-hidden>
            {d.value ? <span className="hbar-fill" style={{ width: `${(d.value / max) * 100}%` }} /> : null}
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

/** One column a week with its number on top. The table underneath adds which tools, week by week. */
export function WeekChart({
  weeks,
  series,
  label,
  tableCaption,
  unit,
}: {
  /** When each week starts, the oldest first. */
  weeks: number[];
  /** The first is drawn; the table has them all. */
  series: Array<{ name: string; values: number[] }>;
  label: string;
  tableCaption: string;
  unit: (n: number) => string;
}) {
  const drawn = series[0].values;
  const max = Math.max(1, ...drawn);
  const month = (at: number) => new Date(at).toLocaleDateString(LOCALE, { month: 'short' });
  const date = (at: number) => new Date(at).toLocaleDateString(LOCALE, { day: 'numeric', month: 'short' });

  return (
    <figure className="week-chart">
      <ol className="weeks" aria-label={label}>
        {weeks.map((at, i) => (
          <li key={at} title={`Week of ${date(at)}: ${unit(drawn[i])}`}>
            <span className="weeks-plot" aria-hidden>
              <b>{drawn[i]}</b>
              {drawn[i] ? <span className="weeks-bar" style={{ height: `${(drawn[i] / max) * 100}%` }} /> : null}
            </span>
            <span aria-hidden>
              {new Date(at).getDate()}
              <br />
              {i === 0 || month(at) !== month(weeks[i - 1]) ? month(at) : null}
            </span>
            <span className="sr-only">
              Week of {date(at)}: {unit(drawn[i])}
            </span>
          </li>
        ))}
      </ol>
      <details className="fold chart-table">
        <summary>Show as a table</summary>
        <div className="chart-table-scroll">
          <table>
            <caption>{tableCaption}</caption>
            <thead>
              <tr>
                <th scope="col">Week of</th>
                {series.map((s) => (
                  <th key={s.name} scope="col">
                    {s.name}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {weeks.map((at, i) => (
                <tr key={at}>
                  <th scope="row">{date(at)}</th>
                  {series.map((s) => (
                    <td key={s.name}>{s.values[i]}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </figure>
  );
}
