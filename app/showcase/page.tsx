import Link from "next/link";

export const metadata = { title: "Project showcase" };

export default function ShowcasePage() {
  return (
    <main aria-label="Project showcase" style={{ position: "fixed", inset: 0, zIndex: 100, background: "#17191d" }}>
      <iframe
        src="/showcase/index.html#overview"
        title="HeatGrid Karachi interactive project showcase"
        style={{ width: "100%", height: "100%", border: 0, display: "block" }}
      />
      <Link
        href="/"
        className="btn"
        style={{ position: "absolute", top: 88, right: 20, zIndex: 2, background: "#202329", color: "#fff", border: "1px solid #667085", boxShadow: "0 4px 16px #0003" }}
      >
        Exit showcase
      </Link>
    </main>
  );
}
