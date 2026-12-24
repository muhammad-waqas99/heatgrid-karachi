"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { categories, inKarachi, type Point, type Report } from "./demo/fixtures";
import { usePreview } from "./demo/Preview";
import { MapLoader } from "./MapLoader";
import { Locate } from "./Shared";
import { ScreenHeading } from "./ScreenHeading";

export function ReportForm() {
  const { camps, setIssues } = usePreview();
  const [pin, setPin] = useState<Point>();
  const [error, setError] = useState("");
  const [area, setArea] = useState("");
  const router = useRouter();

  function pick(point: Point) {
    if (!inKarachi(point)) {
      setPin(undefined);
      setError("Choose a public place within the Karachi demo area.");
      return;
    }
    setPin(point);
    setError("");
  }
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    const description = String(data.get("description")).trim();
    if (!pin || !area.trim() || !description)
      return setError("Choose a pin and enter a public landmark and description.");
    const now = new Date().toISOString();
    const report: Report = {
      id: crypto.randomUUID(),
      name: String(data.get("category")),
      area: area.trim(),
      point: [Number(pin[0].toFixed(3)), Number(pin[1].toFixed(3))],
      description,
      severity: String(data.get("severity")),
      status: "Pending",
      own: true,
      created: now,
      updated: now,
    };
    setIssues((previous) => [report, ...previous]);
    router.push("/reports/" + report.id);
  }

  return (
    <>
      <ScreenHeading section="Clean City" title="Report a waste issue" />
      <form onSubmit={submit} className="split">
        <section className="stack">
          <h2>Mark a public place</h2>
          <p>
            Tap the map or choose a landmark. Avoid homes and identifying details. Demo pins are
            rounded to roughly 100 m.
          </p>
          <MapLoader items={[]} pins={pin ? [pin] : []} focus={pin} onPin={pick} />
          <Locate onPoint={pick} />
          <label className="field">
            Choose a sample landmark
            <select
              defaultValue=""
              onChange={(e) => {
                const camp = camps.find((item) => item.id === e.target.value);
                if (camp) {
                  pick(camp.point);
                  setArea(camp.name);
                }
                e.target.value = "";
              }}
            >
              <option value="">Select a place</option>
              {camps.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                </option>
              ))}
            </select>
          </label>
          <small role="status">{pin ? "Pin selected" : "Choose a location to continue"}</small>
        </section>
        <section className="panel stack">
          <label className="field">
            Public landmark
            <input
              required
              maxLength={100}
              value={area}
              onChange={(e) => setArea(e.target.value)}
              placeholder="Park entrance or street corner"
            />
          </label>
          <label className="field">
            Category
            <select name="category">
              {categories.map((category) => (
                <option key={category}>{category}</option>
              ))}
            </select>
          </label>
          <label className="field">
            Severity as you see it
            <select name="severity" defaultValue="Medium">
              <option>Low</option>
              <option>Medium</option>
              <option>High</option>
            </select>
          </label>
          <label className="field">
            Description
            <textarea
              name="description"
              maxLength={500}
              required
              placeholder="What needs attention here?"
            />
          </label>
          <small>Up to 500 characters. Use fictional details in this preview.</small>
          <label className="row">
            <input type="checkbox" required />I confirm this is a public place.
          </label>
          {error && <p role="alert">{error}</p>}
          <button className="btn" type="submit">
            Submit demo report
          </button>
        </section>
      </form>
    </>
  );
}
