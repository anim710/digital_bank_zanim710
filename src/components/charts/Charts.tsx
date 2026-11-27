"use client";

import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { formatCompactMoney, formatMoney } from "@/lib/money";
import { formatMonth, humanize } from "@/lib/format";

// Colours come from CSS tokens so charts follow light/dark mode automatically.
export const SERIES = ["var(--chart-1)", "var(--chart-2)", "var(--chart-3)", "var(--chart-4)", "var(--chart-5)", "var(--chart-6)"];

const axis = { stroke: "var(--muted)", fontSize: 12, tickLine: false, axisLine: false } as const;
const tooltipStyle = {
  contentStyle: { background: "var(--surface)", border: "1px solid var(--line)", borderRadius: 10, color: "var(--fg)", fontSize: 12 },
  labelStyle: { color: "var(--muted)", marginBottom: 4 },
  cursor: { fill: "var(--surface-2)", opacity: 0.6 },
};

type Series = { key: string; label: string; color?: string };
type Row = Record<string, string | number>;

const moneyTick = (v: number) => formatCompactMoney(v);
const moneyTip = (v: unknown) => formatMoney(Number(v));

export function MoneyAreaChart({ data, series, height = 260 }: { data: Row[]; series: Series[]; height?: number }) {
  return (
    <ResponsiveContainer width="100%" height={height}>
      <AreaChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
        <defs>
          {series.map((s, i) => (
            <linearGradient key={s.key} id={`fill-${s.key}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={s.color ?? SERIES[i]} stopOpacity={0.28} />
              <stop offset="100%" stopColor={s.color ?? SERIES[i]} stopOpacity={0} />
            </linearGradient>
          ))}
        </defs>
        <CartesianGrid stroke="var(--line)" vertical={false} />
        <XAxis dataKey="month" tickFormatter={formatMonth} {...axis} />
        <YAxis tickFormatter={moneyTick} width={64} {...axis} />
        <Tooltip {...tooltipStyle} labelFormatter={(m) => formatMonth(String(m))} formatter={moneyTip} />
        {series.length > 1 && <Legend wrapperStyle={{ fontSize: 12 }} />}
        {series.map((s, i) => (
          <Area key={s.key} type="monotone" dataKey={s.key} name={s.label} stroke={s.color ?? SERIES[i]} strokeWidth={2} fill={`url(#fill-${s.key})`} />
        ))}
      </AreaChart>
    </ResponsiveContainer>
  );
}

export function MoneyBarChart({ data, series, height = 260 }: { data: Row[]; series: Series[]; height?: number }) {
  return (
    <ResponsiveContainer width="100%" height={height}>
      <BarChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }} barGap={4}>
        <CartesianGrid stroke="var(--line)" vertical={false} />
        <XAxis dataKey="month" tickFormatter={formatMonth} {...axis} />
        <YAxis tickFormatter={moneyTick} width={64} {...axis} />
        <Tooltip {...tooltipStyle} labelFormatter={(m) => formatMonth(String(m))} formatter={moneyTip} />
        {series.length > 1 && <Legend wrapperStyle={{ fontSize: 12 }} />}
        {series.map((s, i) => (
          <Bar key={s.key} dataKey={s.key} name={s.label} fill={s.color ?? SERIES[i]} radius={[4, 4, 0, 0]} maxBarSize={28} />
        ))}
      </BarChart>
    </ResponsiveContainer>
  );
}

export function CountLineChart({ data, series, height = 260 }: { data: Row[]; series: Series[]; height?: number }) {
  return (
    <ResponsiveContainer width="100%" height={height}>
      <LineChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
        <CartesianGrid stroke="var(--line)" vertical={false} />
        <XAxis dataKey="month" tickFormatter={formatMonth} {...axis} />
        <YAxis allowDecimals={false} width={40} {...axis} />
        <Tooltip {...tooltipStyle} labelFormatter={(m) => formatMonth(String(m))} />
        <Legend wrapperStyle={{ fontSize: 12 }} />
        {series.map((s, i) => (
          <Line key={s.key} type="monotone" dataKey={s.key} name={s.label} stroke={s.color ?? SERIES[i]} strokeWidth={2} dot={false} />
        ))}
      </LineChart>
    </ResponsiveContainer>
  );
}

export function Donut({ data, valueFormat = "count", height = 240 }: { data: { name: string; value: number }[]; valueFormat?: "count" | "money"; height?: number }) {
  const total = data.reduce((s, d) => s + d.value, 0);
  return (
    <div className="flex flex-col items-center gap-4 sm:flex-row">
      <div className="w-full sm:w-1/2" style={{ height }}>
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie data={data} dataKey="value" nameKey="name" innerRadius="62%" outerRadius="92%" paddingAngle={2} stroke="none">
              {data.map((d, i) => (
                <Cell key={d.name} fill={SERIES[i % SERIES.length]} />
              ))}
            </Pie>
            <Tooltip {...tooltipStyle} formatter={(v) => (valueFormat === "money" ? formatMoney(Number(v)) : Number(v).toLocaleString())} />
          </PieChart>
        </ResponsiveContainer>
      </div>
      <ul className="w-full space-y-2 sm:w-1/2">
        {data.map((d, i) => (
          <li key={d.name} className="flex items-center justify-between gap-3 text-sm">
            <span className="flex items-center gap-2 text-muted">
              <span className="size-2.5 rounded-sm" style={{ background: SERIES[i % SERIES.length] }} aria-hidden />
              {humanize(d.name)}
            </span>
            <span className="font-medium tabular-nums text-fg">
              {valueFormat === "money" ? formatMoney(d.value) : d.value.toLocaleString()}
              <span className="ml-1.5 text-xs text-muted">{total ? Math.round((d.value / total) * 100) : 0}%</span>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
