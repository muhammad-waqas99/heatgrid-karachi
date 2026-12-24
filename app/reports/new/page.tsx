import type { Metadata } from "next";
import { ScreenPlaceholder } from "@/components/ScreenPlaceholder";

const title = "Report a waste issue";

export const metadata: Metadata = { title };

export default function NewReportPage() {
  return (
    <ScreenPlaceholder
      section="Clean City"
      title={title}
      description="Report submission will open once citizen sign-in and public-place reporting are connected."
    />
  );
}
