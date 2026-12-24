import type { Metadata } from "next";
import { ScreenPlaceholder } from "@/components/ScreenPlaceholder";

const title = "Heat safety guide";

export const metadata: Metadata = { title };

export default function SafetyPage() {
  return (
    <ScreenPlaceholder
      section="Heat Relief"
      title={title}
      description="The public heat safety guide is being prepared."
    />
  );
}
