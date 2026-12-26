/**
 * Puts the Python exporter where the browser can load it: the Pyodide runtime,
 * our worker and 'update_ecr.py'. Runs by itself before 'npm run dev' and 'npm run build'.
 * Served from our own site, so exporting needs no other server.
 */
import { copyFile, mkdir } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const target = join(root, "public", "exporter");
const runtime = ["pyodide.mjs", "pyodide.asm.mjs", "pyodide.asm.wasm", "python_stdlib.zip", "pyodide-lock.json"];

await mkdir(target, { recursive: true });
await Promise.all([
  ...runtime.map((name) => copyFile(join(root, "node_modules", "pyodide", name), join(target, name))),
  ...["export-worker.mjs", "update_ecr.py", "sf2.py"].map((name) => copyFile(join(root, "scripts", name), join(target, name))),
]);
