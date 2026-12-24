import type { Metadata } from "next";
import { ScreenPlaceholder } from "@/components/ScreenPlaceholder";

const title = "Operator workspace";

export const metadata: Metadata = { title };

export default function OperatorPage() {
  return (
    <ScreenPlaceholder
      section="Station operations"
      title={title}
      description="Assigned station tools will be available after staff sign-in is connected."
    />
  );
}
