import { ScreenHeading } from "@/components/ScreenHeading";
import { CitizenSignup } from "@/components/CitizenSignup";

export const metadata = { title: "Create a citizen account" };

export default function SignUpPage() {
  return (
    <>
      <ScreenHeading section="Account" title="Create a citizen account" />
      <CitizenSignup />
    </>
  );
}
