import { ScreenHeading } from "@/components/ScreenHeading";

export const metadata = { title: "Project showcase" };

export default function ShowcasePage() {
  return (
    <>
      <ScreenHeading section="About HeatGrid" title="Project showcase" />
      <iframe
        src="/showcase/index.html#overview"
        title="HeatGrid Karachi interactive project showcase"
        style={{ width: "100%", height: "calc(100dvh - 160px)", minHeight: 620, border: 0, borderRadius: 20 }}
      />
    </>
  );
}
