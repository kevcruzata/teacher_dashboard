/**
 * Runs 'update_ecr.py' inside the browser, off the main thread. Learner data goes from the
 * page to this worker and back. It is never uploaded.
 *
 * Copied to /exporter/ as is, because Next.js bundles workers in a format Pyodide does not
 * support. The page side, with the message types, is src/lib/export-xlsx.ts.
 */
import { loadPyodide } from "./pyodide.mjs";

const SCRIPTS = ["update_ecr.py", "sf2.py"];

const BRIDGE = `
import json, sys
sys.path.insert(0, ".")
import sf2, update_ecr

def export(template, template_map, payload):
    try:
        template_map = json.loads(template_map)
        form = sf2 if template_map.get("form") == "SF2" else update_ecr
        data, report = form.fill(template.to_bytes(), template_map, json.loads(payload))
        return data, json.dumps({"warnings": report["warnings"]})
    except update_ecr.PayloadError as error:
        return None, json.dumps({"errors": error.errors})

export
`;

async function get(path) {
  const response = await fetch(path);
  if (!response.ok) throw new Error(`Could not load ${path}`);
  return response;
}

async function startPython() {
  const [python, ...scripts] = await Promise.all([
    loadPyodide({ indexURL: new URL("./", import.meta.url).href }),
    ...SCRIPTS.map((name) => get(`/exporter/${name}`).then((r) => r.text())),
  ]);
  SCRIPTS.forEach((name, i) => python.FS.writeFile(name, scripts[i]));
  return python.runPython(BRIDGE);
}

let python;

async function run({ id, payload }) {
  try {
    python ??= startPython();
    const [fill, mapText] = await Promise.all([
      python,
      get(`/templates/maps/${payload.template}.json`).then((r) => r.text()),
    ]);
    const template = await (await get(`/templates/${JSON.parse(mapText).template}`)).arrayBuffer();
    const result = fill(new Uint8Array(template), mapText, JSON.stringify(payload));
    const [data, report] = [result.get(0), JSON.parse(result.get(1))];
    result.destroy();
    if (!data) return { id, ok: false, errors: report.errors };
    const file = data.toJs();
    data.destroy();
    return { id, ok: true, file, warnings: report.warnings };
  } catch (error) {
    python = undefined; // start clean on the next try
    console.warn("Export failed:", error);
    return { id, ok: false, errors: [] };
  }
}

self.addEventListener("message", async (event) => self.postMessage(await run(event.data)));
