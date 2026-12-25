/** The JSON maps in public/templates/maps: every input cell of each official file. */

export interface MapField {
  id: string;
  label: string;
  type: "text" | "select" | "integer" | "number" | "percent";
  required: boolean;
  options?: (string | number)[];
  prefilled?: number;
  cell: string;
}

export interface EntryColumn {
  key: string;
  label: string;
  item?: string;
  subLabel?: string;
  skill?: string;
  domain?: string;
  strand?: string;
  term?: 1 | 2 | 3;
  classDaysCell?: string;
}

export interface MapGrid {
  id: string;
  sheet: string;
  kind: "scores" | "ratings" | "text" | "daysPresent";
  term?: 1 | 2 | 3;
  options?: string[];
  components?: { key: string; weight: string | number | null; columns: unknown[] }[];
  columns?: EntryColumn[];
}

export interface CatalogSubject {
  category: string;
  cluster: string;
  subject: string;
  offerings: { gradeLevel: number; terms: 1 | 2 | 3 }[];
  weights: Record<string, number | null>;
}

export interface TemplateMap {
  template: string;
  fields: MapField[];
  grids: MapGrid[];
  subjectCatalog?: CatalogSubject[];
}

export const OTHER_ELECTIVE = "OTHER ELECTIVE / SPECIAL CURRICULAR PROGRAM";

const maps = new Map<string, Promise<TemplateMap>>();

export function loadTemplateMap(template: string): Promise<TemplateMap> {
  let map = maps.get(template);
  if (!map) {
    map = fetch(`/templates/maps/${template}.json`).then((r) => {
      if (!r.ok) throw new Error(`Could not load the ${template} map`);
      return r.json() as Promise<TemplateMap>;
    });
    map.catch(() => maps.delete(template)); // allow another try
    maps.set(template, map);
  }
  return map;
}

/** One learning area of the Kinder or Grade 1 ratings, in one term. */
export interface RatingSection {
  grid: string;
  area: string;
  term: 1 | 2 | 3;
  options: string[];
  columns: EntryColumn[];
}

const AREAS: Record<string, string> = {
  reading_literacy: "Reading and Literacy", language: "Language", mathematics: "Mathematics", gmrc: "GMRC", makabansa: "Makabansa",
};

/** Kinder areas are its four domains. Grade 1 areas are its subjects, each in its own sheet. */
export function ratingSections(map: TemplateMap): RatingSection[] {
  return map.grids
    .filter((g) => g.kind === "ratings")
    .flatMap((g) => {
      const subject = Object.keys(AREAS).find((key) => g.id.endsWith(key));
      const groups = new Map<string, RatingSection>();
      for (const column of g.columns ?? []) {
        const term = g.term ?? column.term ?? 1;
        const area = subject ? AREAS[subject] : (column.domain ?? "Ratings").replace(/^[IVX]+\. /, "");
        const id = `${area}:${term}`;
        if (!groups.has(id)) groups.set(id, { grid: g.id, area, term, options: g.options ?? [], columns: [] });
        groups.get(id)!.columns.push(column);
      }
      return [...groups.values()];
    });
}
