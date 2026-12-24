import type { Metadata } from "next";
import { ScreenPlaceholder } from "@/components/ScreenPlaceholder";

const title = "Admin workspace";

export const metadata: Metadata = { title };

export default function AdminPage() {
  return (
    <ScreenPlaceholder
      section="Coordination"
      title={title}
      description="Moderation and cleanup coordination will be available after staff sign-in is connected."
    />
  );
}
