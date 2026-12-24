import type { Metadata } from "next";
import { ScreenPlaceholder } from "@/components/ScreenPlaceholder";

const title = "Trip planner";

export const metadata: Metadata = { title };

export default function TripPage() {
  return (
    <ScreenPlaceholder
      section="Heat Relief"
      title={title}
      description="Route planning and water stops will appear here when routing is connected."
    />
  );
}
