import type { Metadata } from "next";
import { ScreenPlaceholder } from "@/components/ScreenPlaceholder";

const title = "Cleanup details";

export const metadata: Metadata = { title };

export default function CleanupDetailPage() {
  return (
    <ScreenPlaceholder
      section="Community Action"
      title={title}
      description="Event lookup is awaiting integration. Published events will include meeting details and nearby relief points."
      returnHref="/cleanups"
      returnLabel="Back to cleanups"
    />
  );
}
