export const SCHOOL_YEARS = ["2026-2027", "2027-2028", "2028-2029", "2029-2030"];

export const schoolYearLabel = (year: string) => year.replace("-", "\u00a0–\u00a0");

/** Local date as YYYY-MM-DD. toISOString would give yesterday during Philippine mornings. */
export function isoDate(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function dateLabel(iso: string, style: "short" | "long" | "full" = "short"): string {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString(
    "en-PH",
    style === "short"
      ? { month: "short", day: "numeric" }
      : { ...(style === "long" && { weekday: "long" as const }), month: "long", day: "numeric", year: "numeric" },
  );
}

/** 'June 2026' from '2026-06'. */
export function monthLabel(month: string, style: "short" | "long" = "long"): string {
  const [y, m] = month.split("-").map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString("en-PH", { month: style, ...(style === "long" && { year: "numeric" as const }) });
}

export const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

export const downloadJson = (filename: string, data: unknown) =>
  downloadFile(filename, new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }));

export const XLSX_TYPE = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

export function downloadFile(filename: string, file: Blob) {
  const url = URL.createObjectURL(file);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export const slug = (text: string) =>
  text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
