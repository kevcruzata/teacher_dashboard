import type { Metadata } from "next";
import { Trash } from "@/src/components/trash";

export const metadata: Metadata = { title: "Trash" };

export default function TrashPage() {
  return <Trash />;
}
