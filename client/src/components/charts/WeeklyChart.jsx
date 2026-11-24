import { BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid, ResponsiveContainer } from "recharts";

// Own file so pages can lazy-load it (Recharts is the biggest library in the app).
// Colors come from CSS variables, so the chart follows light / dark mode by itself.

function ChartTooltip({ active, payload, label }) {
  if (!active || !payload?.length) return null;
  const n = payload[0].value;
  return (
    <div className="rounded-md border border-border bg-surface px-2.5 py-1.5 shadow-md text-[13px]">
      <p className="font-semibold tabular-nums">{n} {n === 1 ? "application" : "applications"}</p>
      <p className="text-muted">Week of {label}</p>
    </div>
  );
}

// applications per week: one series, so no legend (the card title names it)
export default function WeeklyChart({ data, height = "h-56" }) {
  const max = Math.max(...data.map((d) => d.count), 0);
  return (
    <div className={height} role="img" aria-label={`Applications per week: ${data.map((d) => `${d.week} ${d.count}`).join(", ")}`}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 0, left: -28, bottom: 0 }}>
          <CartesianGrid vertical={false} stroke="var(--border)" />
          <XAxis dataKey="week" tick={{ fill: "var(--muted)", fontSize: 12 }} tickLine={false} axisLine={false} interval="preserveStartEnd" minTickGap={16} />
          <YAxis allowDecimals={false} domain={[0, Math.max(4, max)]} tick={{ fill: "var(--muted)", fontSize: 12 }} tickLine={false} axisLine={false} />
          <Tooltip content={<ChartTooltip />} cursor={{ fill: "var(--surface-2)" }} />
          <Bar dataKey="count" fill="var(--accent)" radius={[4, 4, 0, 0]} maxBarSize={24} isAnimationActive={false} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
