import { Link } from "react-router-dom";
import { STATUS_HEX } from "../../lib/constants";
import { cn } from "../../lib/format";

// Plain HTML charts. The only Recharts chart is in WeeklyChart.jsx.

// the same numbers as a real table, for screen readers and anyone who prefers it
export function TableView({ columns, rows }) {
  return (
    <details className="mt-4 text-[13px]">
      <summary className="text-muted hover:text-fg w-fit rounded-sm">View as table</summary>
      <div className="mt-2 max-h-64 overflow-auto rounded-lg border border-border">
        <table className="w-full">
          <thead className="text-left text-muted border-b border-border">
            <tr>{columns.map((c) => <th key={c} scope="col" className="px-3 py-2 font-medium">{c}</th>)}</tr>
          </thead>
          <tbody className="divide-y divide-border">
            {rows.map((r) => (
              <tr key={r[0]}>{r.map((v, i) => <td key={i} className="px-3 py-1.5 tabular-nums">{v}</td>)}</tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  );
}

// one whole split by status. Legend below repeats name + count, so color is never the only clue.
export function PipelineBar({ data, total }) {
  const pct = (n) => (total ? Math.round((n / total) * 100) : 0);
  return (
    <div>
      <div className="flex gap-0.5 h-7" role="img" aria-label={data.map((s) => `${s.status} ${s.count}, ${pct(s.count)}%`).join("; ")}>
        {total === 0 && <div className="flex-1 rounded-sm bg-surface-2" />}
        {data.map((s) =>
          s.count ? (
            <div
              key={s.status}
              title={`${s.status}: ${s.count} (${pct(s.count)}%)`}
              className="rounded-sm transition-[flex-grow] duration-300 hover:brightness-110"
              style={{ flexGrow: s.count, flexBasis: 0, background: STATUS_HEX[s.status] }}
            />
          ) : null
        )}
      </div>
      <ul className="grid grid-cols-2 sm:grid-cols-4 gap-x-4 gap-y-1 mt-3 -mx-2">
        {data.map((s) => (
          <li key={s.status}>
            <Link to={`/jobs?view=list&status=${s.status}`} className="block rounded-md px-2 py-1.5 hover:bg-surface-2 transition-colors">
              <span className="text-[13px] text-muted flex items-center gap-2">
                <span className="size-2 rounded-full" style={{ background: STATUS_HEX[s.status] }} aria-hidden /> {s.status}
              </span>
              <span className="text-lg font-semibold">{s.count} <span className="text-[13px] font-normal text-muted">{pct(s.count)}%</span></span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

// labeled horizontal bars in HTML: value at the end, one color
export function BarList({ data, total, note }) {
  if (!data.length) return <p className="text-sm text-muted py-4">No data yet.</p>;
  const max = Math.max(...data.map((d) => d.count), 1);
  return (
    <>
      <ul className="space-y-3">
        {data.map((d) => {
          const name = d.name ?? d.stage;
          return (
            <li key={name}>
              <div className="flex justify-between text-sm mb-1.5">
                <span>{name}</span>
                <span className="tabular-nums">
                  <span className="font-medium">{d.count}</span>
                  {total ? <span className="text-muted ml-2 inline-block w-9 text-right">{Math.round((d.count / total) * 100)}%</span> : null}
                </span>
              </div>
              <div className="h-2">
                <div className="h-full rounded-r-sm bg-accent transition-[width] duration-300" style={{ width: `${(d.count / max) * 100}%`, minWidth: d.count ? 2 : 0 }} />
              </div>
            </li>
          );
        })}
      </ul>
      {note && <p className="text-[13px] text-muted mt-4">{note}</p>}
    </>
  );
}

// which source gets replies. Rates on very few applications are faded: they say little.
export function SourceTable({ data }) {
  if (!data.length) return <p className="text-sm text-muted py-4">No data yet.</p>;
  return (
    <div className="overflow-x-auto -mx-5 px-5">
      <table className="w-full text-sm">
        <thead className="text-left text-[13px] text-muted border-b border-border">
          <tr>
            <th scope="col" className="pb-2 font-medium">Source</th>
            <th scope="col" className="pb-2 px-3 font-medium text-right">Applied</th>
            <th scope="col" className="pb-2 px-3 font-medium text-right">Interviews</th>
            <th scope="col" className="pb-2 pl-3 font-medium w-2/5">Reply rate</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {data.map((s) => (
            <tr key={s.name} className={cn(s.count < 3 && "text-muted")}>
              <td className="py-2.5 pr-3 whitespace-nowrap">{s.name}</td>
              <td className="py-2.5 px-3 text-right tabular-nums">{s.count}</td>
              <td className="py-2.5 px-3 text-right tabular-nums">{s.interviewed}</td>
              <td className="py-2.5 pl-3">
                <div className="flex items-center gap-3">
                  <div className="flex-1 h-2 min-w-16">
                    <div className={cn("h-full rounded-r-sm bg-accent", s.count < 3 && "opacity-40")} style={{ width: `${s.responseRate}%` }} />
                  </div>
                  <span className="tabular-nums w-10 text-right">{s.responseRate}%</span>
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
