import Link from "next/link";
import { ChevronRight, Map } from "lucide-react";
export function ScreenHeading({ section, title }: { section: string; title: string }) {
  return (
    <header className="screen-heading">
      <nav aria-label="Breadcrumb">
        <Link href="/">
          <Map size={16} />
          City map
        </Link>
        <ChevronRight size={14} />
        {section}
      </nav>
      <h1>{title}</h1>
    </header>
  );
}
