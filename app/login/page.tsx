import type { Metadata } from "next";
import { ScreenPlaceholder } from "@/components/ScreenPlaceholder";

const title = "Sign in";

export const metadata: Metadata = { title };

export default function LoginPage() {
  return (
    <ScreenPlaceholder
      section="Account"
      title={title}
      description="Citizen and staff sign-in will be available here once accounts are connected."
    />
  );
}
