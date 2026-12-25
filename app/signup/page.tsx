import {Identity} from "@/components/Controls";
import Link from "next/link";
import { ScreenHeading } from "@/components/ScreenHeading";

export const metadata = { title: "Citizen account" };

export default function SignUpPage() {
  return (
    <>
      <ScreenHeading section="Account" title="Get a citizen account" />
      <section className="panel stack account-help">
        <Identity/><h2>Account access by invitation</h2>
        <p>
          The HeatGrid team issues confirmed accounts for the pilot. Ask your pilot coordinator to
          set up a citizen account.
        </p>
        <Link className="btn" href="/login">
          Back to sign in
        </Link>
      </section>
    </>
  );
}
