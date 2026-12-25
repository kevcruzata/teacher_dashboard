import { Button } from "../ui";

export function MapStatus({ failed, retry }: { failed: boolean; retry: () => void }) {
  return failed ? (
    <div role="alert" className="flex flex-wrap items-center gap-4 rounded-md bg-coral-soft px-4 py-3 text-coral">
      The layout of the official file did not load. Check your connection.
      <Button onClick={retry}>Try again</Button>
    </div>
  ) : (
    <p role="status" className="py-8 text-muted">Loading the official layout…</p>
  );
}
