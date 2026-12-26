"use client";

import type { ReactNode } from "react";
import {
  Bar, BarChart, CartesianGrid, LabelList, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from "recharts";
import { dateLabel, monthLabel } from "@/src/lib/format";
import type { ClassMetrics } from "@/src/lib/metrics";
import { Legend, swatch } from "./key";
import { COLOR } from "./tones";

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
// Drawn at once: an entrance animation would hide the data again after every score change.
const MOTION = { isAnimationActive: false };

/** The drawing. Screen readers get the same facts as text beside it. */
function Frame({ children }: { children: ReactNode }) {
  return (
    <div aria-hidden="true" className="h-64">
      <ResponsiveContainer width="100%" height="100%" initialDimension={{ width: 320, height: 256 }}>
        {children}
      </ResponsiveContainer>
    </div>
  );
}

const DAY_MARKS = [
  { key: "present", name: "Present", color: "var(--chart-1)" },
  { key: "late", name: "Late", color: "var(--chart-4)" },
  { key: "absent", name: "Absent", color: "var(--chart-5)" },
];

/** One bar per day, or per month when the dates are months like '2026-06'. */
export function TrendChart({ data }: { data: Omit<ClassMetrics["trend"][number], "attended" | "marked">[] }) {
  const label = (d: string, style: "short" | "long") => (d.length === 7 ? monthLabel(d, style) : dateLabel(d, style));
  return (
    <>
      <Frame>
        <BarChart accessibilityLayer={false} data={data} margin={{ left: -24, right: 0, top: 8, bottom: 0 }}>
          <CartesianGrid vertical={false} stroke="var(--line)" />
          <XAxis dataKey="date" tickFormatter={(d: string) => label(d, "short")} minTickGap={24} {...axis} />
          <YAxis allowDecimals={false} {...axis} axisLine={false} />
          <Tooltip {...tooltip} labelFormatter={(d) => label(String(d), "long")} />
          {DAY_MARKS.map((m) => (
            <Bar key={m.key} dataKey={m.key} name={m.name} stackId="day" fill={m.color} stroke="var(--canvas)" strokeWidth={1} maxBarSize={40} {...MOTION} />
          ))}
        </BarChart>
      </Frame>
      <Legend items={DAY_MARKS.map((m) => swatch(m.color, m.name))} />
    </>
  );
}

/** Same colours as the gradebook sections. */
export function ComponentChart({ data }: { data: ClassMetrics["componentAverages"] }) {
  const rows = [0, 1, 2]
    .filter((i) => data.some((c) => c.terms[i] !== null))
    .map((i) => ({
      name: `Term ${i + 1}`,
      ...Object.fromEntries(data.map((c) => [c.key, c.terms[i] === null ? null : Math.round(c.terms[i])])),
    }));
  return (
    <>
      <Frame>
        <BarChart accessibilityLayer={false} data={rows} margin={{ left: -20, right: 0, top: 20, bottom: 0 }} barGap={3} barCategoryGap="22%">
          <CartesianGrid vertical={false} stroke="var(--line)" />
          <XAxis dataKey="name" interval={0} {...axis} />
          <YAxis domain={[0, 100]} {...axis} axisLine={false} />
          <Tooltip {...tooltip} formatter={(value) => `${value}%`} />
          {data.map((c) => (
            <Bar key={c.key} dataKey={c.key} name={c.label} fill={COLOR[c.tone]} radius={[3, 3, 0, 0]} maxBarSize={72} {...MOTION}>
              <LabelList dataKey={c.key} position="top" style={valueLabel} />
            </Bar>
          ))}
        </BarChart>
      </Frame>
      <Legend items={data.map((c) => swatch(COLOR[c.tone], c.label))} />
    </>
  );
}

/** One learner against the class, term by term. */
export function GradeTrend({ data }: { data: { name: string; learner: number | null; class: number | null }[] }) {
  // Numbers go on the side away from the class line and the passing line.
  const low = data.some((d) => d.learner !== null && d.class !== null && d.learner < d.class);
  return (
    <>
      <Frame>
        <LineChart accessibilityLayer={false} data={data} margin={{ left: -20, right: 24, top: 24, bottom: 0 }}>
          <CartesianGrid vertical={false} stroke="var(--line)" />
          <XAxis dataKey="name" padding={{ left: 32, right: 32 }} {...axis} />
          <YAxis domain={[60, 100]} ticks={[60, 70, 75, 80, 90, 100]} {...axis} axisLine={false} />
          <Tooltip {...tooltip} />
          <ReferenceLine y={75} stroke="var(--coral)" strokeWidth={2} />
          <Line dataKey="learner" name="This learner" stroke="var(--accent)" strokeWidth={3} dot={{ r: 6, fill: "var(--accent)", strokeWidth: 0 }} {...MOTION}>
            <LabelList dataKey="learner" position={low ? "bottom" : "top"} offset={12} style={{ ...valueLabel, fontSize: 16 }} />
          </Line>
          <Line dataKey="class" name="Class average" stroke="var(--muted)" strokeWidth={2} strokeDasharray="6 5" dot={{ r: 3, fill: "var(--muted)", strokeWidth: 0 }} {...MOTION} />
        </LineChart>
      </Frame>
      <Legend items={[swatch("var(--accent)", "This learner", "line"), swatch("var(--muted)", "Class average", "dashed"), swatch("var(--coral)", "75, passing", "line")]} />
    </>
  );
}

export function ScoreTrend({ data, tone }: {
  data: { id: string; name: string; full: string; learner: number | null; class: number | null }[];
  tone: keyof typeof COLOR;
}) {
  const names = new Map(data.map((d) => [d.id, d]));
  return (
    <Frame>
      <LineChart accessibilityLayer={false} data={data} margin={{ left: -20, right: 24, top: 24, bottom: 0 }}>
        <CartesianGrid vertical={false} stroke="var(--line)" />
        <XAxis dataKey="id" tickFormatter={(id: string) => names.get(id)?.name ?? ""} padding={{ left: 24, right: 24 }} minTickGap={12} {...axis} />
        <YAxis domain={[0, 100]} {...axis} axisLine={false} />
        <Tooltip {...tooltip} labelFormatter={(id) => names.get(String(id))?.full} formatter={(value) => `${value}%`} />
        <Line connectNulls dataKey="learner" name="This learner" stroke={COLOR[tone]} strokeWidth={3} dot={{ r: 6, fill: COLOR[tone], strokeWidth: 0 }} {...MOTION}>
          <LabelList dataKey="learner" position="top" offset={12} style={valueLabel} />
        </Line>
        <Line connectNulls dataKey="class" name="Class average" stroke="var(--muted)" strokeWidth={2} strokeDasharray="6 5" dot={false} {...MOTION} />
      </LineChart>
    </Frame>
  );
}
