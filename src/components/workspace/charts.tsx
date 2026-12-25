"use client";

import type { ReactNode } from "react";
import {
  Area, AreaChart, Bar, BarChart, CartesianGrid, LabelList, Legend, Rectangle, ResponsiveContainer, Tooltip, XAxis, YAxis,
  type BarShapeProps,
} from "recharts";
import { dateLabel } from "@/src/lib/format";
import type { ClassMetrics } from "@/src/lib/metrics";

// Colours are CSS variables, so the charts follow the light and dark themes by themselves.
const axis = { tick: { fill: "var(--muted)", fontSize: 13 }, tickLine: false, axisLine: { stroke: "var(--line)" } };
const valueLabel = { fill: "var(--ink)", fontSize: 13, fontWeight: 600 };
const tooltip = {
  contentStyle: {
    background: "var(--surface)", border: "1px solid var(--line)", borderRadius: 8, color: "var(--ink)", fontSize: 14,
  },
  itemStyle: { color: "var(--ink)" },
  cursor: { fill: "var(--sunken)", stroke: "var(--line)" },
};
const legend = (value: string) => <span style={{ color: "var(--muted)", fontSize: 14 }}>{value}</span>;
// Drawn at once: an entrance animation would hide the data again after every score change.
const MOTION = { isAnimationActive: false };

function Frame({ children }: { children: ReactNode }) {
  return (
    <div className="h-64">
      <ResponsiveContainer width="100%" height="100%" initialDimension={{ width: 320, height: 256 }}>
        {children}
      </ResponsiveContainer>
    </div>
  );
}

const DESCRIPTOR_COLORS = ["var(--chart-1)", "var(--chart-2)", "var(--chart-3)", "var(--chart-4)", "var(--chart-5)"];

const DescriptorBar = (props: BarShapeProps) => <Rectangle {...props} fill={DESCRIPTOR_COLORS[props.index]} />;

/** Horizontal bars, so the five descriptor names stay readable on a phone. */
export function DistributionChart({ data }: { data: ClassMetrics["distribution"] }) {
  const rows = data.map((d) => ({ ...d, label: `${d.name} (${d.range})` }));
  return (
    <Frame>
      <BarChart data={rows} layout="vertical" margin={{ left: 0, right: 32, top: 0, bottom: 0 }}>
        <XAxis type="number" hide allowDecimals={false} />
        <YAxis type="category" dataKey="label" width={156} {...axis} />
        <Tooltip {...tooltip} />
        <Bar dataKey="count" name="Learners" radius={[0, 4, 4, 0]} barSize={26} shape={DescriptorBar} {...MOTION}>
          <LabelList dataKey="count" position="right" style={valueLabel} />
        </Bar>
      </BarChart>
    </Frame>
  );
}

export function TrendChart({ data }: { data: ClassMetrics["trend"] }) {
  const dot = (color: string) => ({ r: 3, fill: color, strokeWidth: 0, fillOpacity: 1 });
  return (
    <Frame>
      <AreaChart data={data} margin={{ left: -24, right: 12, top: 8, bottom: 0 }}>
        <CartesianGrid vertical={false} stroke="var(--line)" />
        <XAxis dataKey="date" tickFormatter={(d: string) => dateLabel(d)} minTickGap={24} {...axis} />
        <YAxis allowDecimals={false} {...axis} axisLine={false} />
        <Tooltip {...tooltip} labelFormatter={(d) => dateLabel(String(d), "long")} />
        <Legend formatter={legend} iconType="plainline" />
        <Area dataKey="present" name="Present" stroke="var(--chart-1)" strokeWidth={2.5} fill="var(--chart-1)" fillOpacity={0.12} dot={dot("var(--chart-1)")} {...MOTION} />
        <Area dataKey="absentOrLate" name="Absent or late" stroke="var(--chart-5)" strokeWidth={2.5} strokeDasharray="5 4" fill="var(--chart-5)" fillOpacity={0.12} dot={dot("var(--chart-5)")} {...MOTION} />
      </AreaChart>
    </Frame>
  );
}

const SHORT = { ww: "Written works", pt: "Performance", ex: "Exams" };
const TERM_COLORS = ["var(--chart-3)", "var(--chart-2)", "var(--chart-1)"];

export function ComponentChart({ data }: { data: ClassMetrics["componentAverages"] }) {
  const rows = data.map((c) => ({
    name: SHORT[c.component],
    ...Object.fromEntries(c.terms.map((t, i) => [`t${i}`, t === null ? null : Math.round(t)])),
  }));
  const terms = [0, 1, 2].filter((i) => data.some((c) => c.terms[i] !== null));
  return (
    <Frame>
      <BarChart data={rows} margin={{ left: -20, right: 0, top: 20, bottom: 0 }} barGap={3}>
        <CartesianGrid vertical={false} stroke="var(--line)" />
        <XAxis dataKey="name" interval={0} {...axis} />
        <YAxis domain={[0, 100]} {...axis} axisLine={false} />
        <Tooltip {...tooltip} formatter={(value) => `${value}%`} />
        <Legend formatter={legend} iconType="square" />
        {terms.map((i) => (
          <Bar key={i} dataKey={`t${i}`} name={`Term ${i + 1}`} fill={TERM_COLORS[i]} radius={[4, 4, 0, 0]} maxBarSize={36} {...MOTION}>
            <LabelList dataKey={`t${i}`} position="top" style={valueLabel} />
          </Bar>
        ))}
      </BarChart>
    </Frame>
  );
}
