export function ScreenHeading({ section, title }: { section: string; title: string }) {
  return (
    <header className="screen-heading">
      <p>{section}</p>
      <h1>{title}</h1>
    </header>
  );
}
