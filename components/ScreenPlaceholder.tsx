import Link from "next/link";
import { NavIcon } from "./NavIcon";
import { ScreenHeading } from "./ScreenHeading";

interface ScreenPlaceholderProps {
  section: string;
  title: string;
  description: string;
  returnHref?: string;
  returnLabel?: string;
}

export function ScreenPlaceholder({
  section,
  title,
  description,
  returnHref = "/",
  returnLabel = "Back to city map",
}: ScreenPlaceholderProps) {
  return (
    <>
      <ScreenHeading section={section} title={title} />
      <div className="placeholder">
        <p>{description}</p>
        <Link className="text-link" href={returnHref}>{returnLabel}<NavIcon name="arrow" /></Link>
      </div>
    </>
  );
}
