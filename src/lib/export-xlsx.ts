/** Messages to and from scripts/export-worker.mjs. */
type ExportRequest = { id: number; payload: { template: string; keepBlankRows?: boolean } };
export type ExportResponse =
  | { id: number; ok: true; file: Uint8Array<ArrayBuffer>; warnings: string[] }
  /** 'errors' lists payload problems found by the script. Empty = something else went wrong. */
  | { id: number; ok: false; errors: string[] };

let worker: Worker | undefined;
let lastId = 0;

/** Fills the official template in the background. The first call also starts Python, which takes longer. */
export function exportXlsx(payload: ExportRequest["payload"]): Promise<ExportResponse> {
  const id = ++lastId;
  const current = (worker ??= new Worker("/exporter/export-worker.mjs", { type: "module" }));
  return new Promise((resolve) => {
    const finish = (response: ExportResponse) => {
      current.removeEventListener("message", onMessage);
      current.removeEventListener("error", onError);
      resolve(response);
    };
    const onMessage = (event: MessageEvent<ExportResponse>) => event.data.id === id && finish(event.data);
    const onError = () => {
      current.terminate();
      if (worker === current) worker = undefined;
      finish({ id, ok: false, errors: [] });
    };
    current.addEventListener("message", onMessage);
    current.addEventListener("error", onError);
    current.postMessage({ id, payload } satisfies ExportRequest);
  });
}
