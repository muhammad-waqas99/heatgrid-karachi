import Link from "next/link";
import { MapLoader } from "@/components/MapLoader";
import { NavIcon } from "@/components/NavIcon";
import { ScreenHeading } from "@/components/ScreenHeading";

export default function CityMapPage() {
  return (
    <>
      <ScreenHeading section="Heat Relief" title="City map" />
      <div className="discovery-layout">
        <MapLoader />
        <aside className="relief-directory" aria-labelledby="directory-title">
          <h2 id="directory-title">Water &amp; shade</h2>
          <p>Station listings will appear here once the relief directory is connected.</p>
          <nav aria-label="Heat relief resources" className="resource-links">
            <Link href="/trip">Trip planner<NavIcon name="arrow" /></Link>
            <Link href="/safety">Heat safety guide<NavIcon name="arrow" /></Link>
          </nav>
        </aside>
      </div>
    </>
  );
}
