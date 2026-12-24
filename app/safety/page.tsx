import Link from "next/link";
import { Phone, TriangleAlert, Sun, Thermometer } from "lucide-react";
import { ScreenHeading } from "@/components/ScreenHeading";

import { Forecast } from "@/components/Forecast";

export const metadata = { title: "Heat safety guide" };

export default function SafetyPage() {
  return (
    <>
      <ScreenHeading section="Heat Relief" title="Heat safety guide" />
      <div className="split safety">
        <section className="stack emergency">
          <h2 className="row">
            <TriangleAlert />
            Possible heat stroke
          </h2>
          <p>
            Confusion, collapse, loss of consciousness or seizures during heat exposure can signal
            an emergency.
          </p>
          <a href="tel:1122" className="btn">
            <Phone size={18} />
            Call Sindh Rescue 1122
          </a>
          <p>
            Stay with the person. Move them to shade if safe, remove extra outer clothing and start
            cooling immediately with wet cloths and moving air.
          </p>
          <a className="underline" href="https://sers.gos.pk/contact-us/">
            Sindh Rescue emergency contacts
          </a>
        </section>
        <section className="stack">
          <h2 className="row">
            <Sun />
            Take breaks in the shade
          </h2>
          <p>
            Carry drinking water, pause often and check on others. Direct sun and physical effort
            can add to heat stress.
          </p>
          <h2 className="row">
            <Thermometer />
            Watch for heat exhaustion
          </h2>
          <p>
            Headache, dizziness, weakness, nausea and heavy sweating can be warning signs. Stop
            activity, move somewhere cool, stay with someone and seek medical care.
          </p>
          <a
            className="text-link"
            href="https://www.cdc.gov/niosh/heat-stress/about/illnesses.html"
          >
            CDC heat illness guidance
          </a>
          <Link className="btn" href="/">
            Find water and shade
          </Link>
        </section>
      </div>
      <Forecast />
    </>
  );
}
