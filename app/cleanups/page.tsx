import type { Metadata } from "next";
import { ScreenPlaceholder } from "@/components/ScreenPlaceholder";

const title = "Community cleanups";

export const metadata: Metadata = { title };

export default function CleanupsPage() {
  return (
    <ScreenPlaceholder
      section="Community Action"
      title={title}
      description="Published events will appear here once the cleanup calendar is connected."
    />
  );
}
