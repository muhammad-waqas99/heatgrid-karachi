import type { Metadata } from "next";
import { ScreenPlaceholder } from "@/components/ScreenPlaceholder";

const title = "Report details";

export const metadata: Metadata = { title };

export default function ReportDetailPage() {
  return (
    <ScreenPlaceholder
      section="Clean City"
      title={title}
      description="Report lookup is awaiting integration. Verified public details will appear here."
    />
  );
}
