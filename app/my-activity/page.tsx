import type { Metadata } from "next";
import { ScreenPlaceholder } from "@/components/ScreenPlaceholder";

const title = "My activity";

export const metadata: Metadata = { title };

export default function MyActivityPage() {
  return (
    <ScreenPlaceholder
      section="Account"
      title={title}
      description="Your reports and cleanup participation will appear here once citizen accounts are connected."
    />
  );
}
