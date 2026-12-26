"use client";
import { PhotoPicker, type Photo } from "./ReportPhotos";
import { uploadReportEvidence } from "@/lib/evidence";
import { notify } from "./Feedback";
import { CustomPopover } from "./Disclosure";
import { CustomSelect } from "./CustomSelect";

import { useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { categories, inKarachi, type Point, type Report } from "./demo/fixtures";
import { submitReport } from "@/lib/city";
import { reportCategories, reportSeverities } from "@/lib/types";
import { useActionId, useMutation } from "./useMutation";
import { usePreview } from "./demo/Preview";
import { MapLoader } from "./MapLoader";
import { Locate } from "./Shared";
import { ScreenHeading } from "./ScreenHeading";

export function ReportForm() {
  const { camps, setIssues, live } = usePreview();
  const [pin, setPin] = useState<Point>();
  const [stationId, setStationId] = useState<string>();
  const [confirmed, setConfirmed] = useState(false);
  const [latitudeInput, setLatitudeInput] = useState("");
  const [longitudeInput, setLongitudeInput] = useState("");
  const [coordinatesEdited, setCoordinatesEdited] = useState(false);
  const [pinError, pinMessage] = useState("");
  const [error, setError] = useState("");
  const [area, setArea] = useState("");
  const submitted = useRef(false);
  const router = useRouter();
  const actionId = useActionId();
  const mutation = useMutation();

  const [photos, setPhotos] = useState<Photo[]>([]),
    [checking, check] = useState(false),
    [saving, busy] = useState(false),
    [saved, save] = useState("");
  async function attach(reportId: string) {
    if (submitted.current || checking) return;
    submitted.current = true;
    busy(true);
    try {
      for (const p of photos) {
        if (p.progress === 100) continue;
        const patch = (progress: number, error?: string) =>
          setPhotos((old) => old.map((x) => (x.id === p.id ? { ...x, progress, error } : x)));
        patch(1);
        const result = await uploadReportEvidence({ reportId, kind: "before" }, p.file, p.id, (n) =>
          patch(n),
        );
        if (!result.ok) {
          patch(0, result.error.message);
          notify("Report saved. Retry the remaining photos.", "warning");
          return;
        }
        patch(100);
      }
      if (photos.length) notify("Private evidence attached.", "success");
      router.push("/reports/" + reportId);
    } finally {
      busy(false);
      submitted.current = false;
    }
  }
  function pick(point: Point, linkedStationId?: string) {
    if (saved || mutation.pending) return;
    if (!inKarachi(point)) {
      setError("Choose a public place within the supported Karachi area.");
      return;
    }
    pinMessage("");
    setStationId(linkedStationId);
    setPin(point);
    setLatitudeInput(point[0].toFixed(6));
    setLongitudeInput(point[1].toFixed(6));
    setCoordinatesEdited(false);
    setConfirmed(false);
    setError("");
  }
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (submitted.current || mutation.pending || checking) return;
    if (saved) return attach(saved);
    const data = new FormData(e.currentTarget);
    const description = String(data.get("description")).trim();
    if (coordinatesEdited) return setError("Select Place pin to apply the edited coordinates.");
    if (data.get("publicPlace") !== "on") return setError("Confirm that the pin is in a public place.");
    if (!pin || (!live && !area.trim()) || !description)
      return setError("Choose a pin and enter a public landmark and description.");
    setError("");
    const category = reportCategories.find((_, index) => categories[index] === data.get("category"));
    const severity = reportSeverities.find((level) => level === String(data.get("severity")).toLowerCase());
    if (!category || !severity) return setError("Choose a report category and severity.");
    if (live) {
      const input = {
        category,
        severity,
        description,
        lat: pin[0],
        lng: pin[1],
        landmark: area.trim() || undefined,
        stationId,
      };
      const id = actionId(input);
      if (await mutation.run(() => submitReport({ ...input, id }), live.refresh, "Report submitted.")) {
        save(id);
        await attach(id);
      }
      return;
    }
    submitted.current = true;
    const now = new Date().toISOString();
    const report: Report = {
      id: crypto.randomUUID(),
      previewPhotos: photos.map((p) => p.blob),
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
    notify("Demo report saved for this preview.", "success");
    router.push("/reports/" + report.id);
  }

  return (
    <>
      <ScreenHeading section="Clean City" title="Report a waste issue" />
      <form onSubmit={submit} className="split report-form">
        <section className="stack" inert={!!saved || mutation.pending}>
          <h2>
            <span className="phase">1</span>Mark a public place in Karachi
          </h2>
          <p>
            Tap the map, drag your pin, or choose a landmark. Avoid homes and identifying details. Published
            pins are rounded to about 100 m.
          </p>
          <MapLoader
            pinLabels={["Report"]}
            items={[]}
            pins={pin ? [pin] : []}
            focus={pin}
            onPin={pick}
            onPinMove={(_, point) => pick(point)}
          />
          <div className="report-location">
            <Locate onPoint={pick} />
            <label className="field">
              Choose a nearby landmark
              <CustomSelect
                defaultValue=""
                onChange={(e) => {
                  const camp = camps.find((item) => item.id === e.target.value);
                  if (camp) {
                    pick(camp.point, camp.id);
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
              </CustomSelect>
            </label>
          </div>
          <small className="pin-readout" role="status">
            {pin
              ? `Private pin · ${pin[0].toFixed(6)}, ${pin[1].toFixed(6)}`
              : "Choose a location to continue"}
          </small>
          <CustomPopover label="Enter coordinates manually">
            <div
              className="row wrap"
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  e.currentTarget.querySelector("button")?.click();
                }
              }}
            >
              <label className="field">
                Latitude
                <input
                  inputMode="decimal"
                  value={latitudeInput}
                  onChange={(e) => {
                    setLatitudeInput(e.target.value);
                    setConfirmed(false);
                    setCoordinatesEdited(true);
                  }}
                />
              </label>
              <label className="field">
                Longitude
                <input
                  inputMode="decimal"
                  value={longitudeInput}
                  onChange={(e) => {
                    setLongitudeInput(e.target.value);
                    setConfirmed(false);
                    setCoordinatesEdited(true);
                  }}
                />
              </label>
              <button
                type="button"
                className="plain"
                onClick={(e) => {
                  const point: Point = [Number(latitudeInput), Number(longitudeInput)];
                  if (!inKarachi(point)) {
                    pinMessage("Choose a public place within the supported Karachi area.");
                    return;
                  }
                  pick(point);
                  e.currentTarget.closest("dialog")?.close();
                }}
              >
                Place pin
              </button>
            </div>
            {pinError && <small role="alert">{pinError}</small>}
          </CustomPopover>
        </section>
        <section className="panel stack">
          <h2>
            <span className="phase">2</span>Describe the issue
          </h2>
          <fieldset className="stack" disabled={!!saved || mutation.pending}>
            <label className="field">
              Public landmark {live && "· optional"}
              <input
                required={!live}
                minLength={2}
                maxLength={100}
                value={area}
                onChange={(e) => setArea(e.target.value)}
                placeholder="Park entrance or street corner"
              />
            </label>
            <div className="issue-fields">
              <label className="field">
                Category
                <CustomSelect name="category">
                  {categories.map((category) => (
                    <option key={category}>{category}</option>
                  ))}
                </CustomSelect>
              </label>
              <label className="field">
                Severity as you see it
                <CustomSelect name="severity" defaultValue="Medium">
                  <option>Low</option>
                  <option>Medium</option>
                  <option>High</option>
                </CustomSelect>
              </label>
            </div>
            <label className="field">
              Description
              <textarea
                name="description"
                maxLength={500}
                required
                placeholder="What needs attention here?"
              />
            </label>
            <small>
              Up to 500 characters.{" "}
              {live ? "Avoid sharing private details." : "Use fictional details in this preview."}
            </small>
            <label className="row">
              <input
                type="checkbox"
                name="publicPlace"
                checked={confirmed}
                onChange={(e) => setConfirmed(e.target.checked)}
                required
              />
              I confirm this is a public place.
            </label>
          </fieldset>
          <PhotoPicker
            photos={photos}
            set={setPhotos}
            locked={saving || mutation.pending}
            checking={checking}
            onCheck={check}
            preview={!live}
          />
          {saved && !saving && (
            <div role="status">
              Report saved. Retry photos or{" "}
              <button type="button" className="text-link" onClick={() => router.push("/reports/" + saved)}>
                open saved report
              </button>
              .
            </div>
          )}
          {error && <p role="alert">{error}</p>}
          {mutation.message && (
            <p className="feedback error" role="alert">
              {mutation.message.text}
            </p>
          )}
          <button
            className="btn"
            type="submit"
            aria-busy={mutation.pending || saving}
            disabled={mutation.pending || saving || checking}
          >
            {saving
              ? "Uploading photos…"
              : saved
                ? photos.some((p) => p.progress < 100)
                  ? "Retry photos"
                  : "Open report"
                : mutation.pending
                  ? "Submitting…"
                  : live
                    ? "Submit report"
                    : "Submit demo report"}
          </button>
        </section>
      </form>
    </>
  );
}
