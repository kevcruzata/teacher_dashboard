import type { Metadata } from "next";
import { Suspense } from "react";
import { Loading } from "@/src/components/ui";
import { Workspace } from "@/src/components/workspace/workspace";

export const metadata: Metadata = { title: "Class" };

export default function ClassPage() {
  // The class id is only known in the browser, where the data lives.
  return (
    <Suspense fallback={<Loading />}>
      <Workspace />
    </Suspense>
  );
}
