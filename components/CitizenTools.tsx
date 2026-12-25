"use client";
import { AnimatedDisclosure } from "./Disclosure";
import {CustomSelect} from "./CustomSelect";

import { useCallback, useState, type FormEvent } from "react";
import { getCitizenSettings, getReliefRequests, getReportHistory, reviewReliefRequest, saveCitizenSettings, submitReliefRequest } from "@/lib/operations";
import type { ReliefRequest } from "@/lib/database.types";
import { DataNotice } from "./DataNotice";
import { Locate } from "./Shared";
import { MapLoader } from "./MapLoader";
import { stamp, titleCase, type Point } from "./demo/fixtures";
import { useActionId, useMutation } from "./useMutation";
import { useOperation } from "./useOperation";
import { setWaterBreakReminder } from "./Reminder";

const requestLabels = {
  water_station: "New water station",
  cooling_shelter: "Cooling shelter",
  resource_shortage: "Resource shortage",
} satisfies Record<ReliefRequest["kind"], string>;

export function ReportTimeline({ reportId }: { reportId: string }) {
  const read = useCallback(() => getReportHistory(reportId), [reportId]);
  const { data, error, refresh } = useOperation(read);
  return (
    <section className="entry stack">
      <h3>Status history</h3>
      {error && <DataNotice error retry={() => void refresh()}>{error}</DataNotice>}
      {!data && !error && <DataNotice loading>Loading status history…</DataNotice>}
      {data?.length === 0 && <p>No history available.</p>}
      {data && data.length > 0 && <ol className="timeline">
        {data.map((entry) => <li key={entry.version}>{titleCase(entry.status)} · {stamp(entry.changed_at)}</li>)}
      </ol>}
    </section>
  );
}

function CitizenProfile({ userId }: { userId: string }) {
  const load = useCallback(() => getCitizenSettings(userId), [userId]);
  const { data, error, refresh } = useOperation(load);
  const mutation = useMutation();

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    const waterBreakMinutes = Number(values.get("interval"));
    const settings = { displayName: String(values.get("displayName")).trim(), waterBreakMinutes };
    if (await mutation.run(() => saveCitizenSettings(settings, Boolean(data)), refresh, "Profile settings saved.")) {
      setWaterBreakReminder(waterBreakMinutes * 60);
    }
  }

  return (
    <section className="entry stack">
      <h2>Profile and hydration settings</h2>
      {error && <DataNotice error retry={() => void refresh()}>{error}</DataNotice>}
      {data === undefined && !error && <DataNotice loading>Loading profile settings…</DataNotice>}
      {data !== undefined && (
        <form className="stack" onSubmit={save}>
          <label className="field">Display name<input name="displayName" defaultValue={data?.display_name}
            required minLength={2} maxLength={60} autoComplete="nickname" /></label>
          <label className="field">Water break reminder
            <CustomSelect name="interval" defaultValue={data?.water_break_minutes ?? 0}>
              <option value="0">Off</option>
              {[15, 30, 45, 60].map((minutes) => <option key={minutes} value={minutes}>{minutes} minutes</option>)}
            </CustomSelect>
          </label>
          <button className="btn outline" disabled={mutation.pending}>Save profile</button>
        </form>
      )}
      {mutation.message && <DataNotice error={mutation.message.error}>{mutation.message.text}</DataNotice>}
    </section>
  );
}

function RequestForm({ refresh }: { refresh: () => Promise<void> }) {
  const [point, setPoint] = useState<Point>();
  const [error, setError] = useState("");
  const idFor = useActionId();
  const mutation = useMutation();

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    if (!point) {
      setError("Choose a location on the map or use GPS.");
      return;
    }
    const values = new FormData(form);
    const payload = { kind: String(values.get("kind")), lat: point[0], lng: point[1], description: String(values.get("description")).trim() };
    const id = idFor(payload);
    if (await mutation.run(() => submitReliefRequest({ id, ...payload }), refresh, "Relief request submitted.")) {
      setPoint(undefined);
      setError("");
      idFor({ completed: id });
      form.reset();
    }
  }

  function pick(location: Point) {
    setPoint(location);
    setError("");
  }

  return (
    <AnimatedDisclosure className="entry" label="Request a water station, shelter or supplies">
      <form className="stack mt-4" onSubmit={submit}>
        <MapLoader items={[]} pins={point ? [point] : []} focus={point} onPin={pick} onPinMove={(_, location) => pick(location)} />
        <Locate onPoint={pick} />
        <small>{point ? `${point[0].toFixed(6)}, ${point[1].toFixed(6)}` : "Choose a public location"}</small>
        <label className="field">Request type<CustomSelect name="kind">
          {Object.entries(requestLabels).map(([kind, label]) => <option key={kind} value={kind}>{label}</option>)}
        </CustomSelect></label>
        <label className="field">Describe the local need<textarea name="description" required minLength={8} maxLength={500} /></label>
        <label className="row"><input type="checkbox" required />This is a public location.</label>
        {error && <DataNotice error>{error}</DataNotice>}
        {mutation.message && <DataNotice error={mutation.message.error}>{mutation.message.text}</DataNotice>}
        <button className="btn" disabled={mutation.pending}>Submit relief request</button>
      </form>
    </AnimatedDisclosure>
  );
}

export function ReliefRequestQueue({ userId }: { userId?: string }) {
  const load = useCallback(() => getReliefRequests(userId), [userId]);
  const { data, error, refresh } = useOperation(load);
  const mutation = useMutation();

  return (
    <section className="stack">
      <h2>{userId ? "My relief requests" : "Community relief requests"}</h2>
      {userId && data && <RequestForm refresh={refresh} />}
      {error && <DataNotice error retry={() => void refresh()}>{error}</DataNotice>}
      {!error && !data && <DataNotice loading>Loading relief requests…</DataNotice>}
      {data?.length === 0 && <p>No requests submitted.</p>}
      {data?.map((request) => (
        <article key={request.id} className="entry stack">
          <h3>{requestLabels[request.kind]}</h3>
          <p>{request.description}</p>
          <small>{titleCase(request.state)} · {stamp(request.created_at)} · {request.lat.toFixed(6)}, {request.lng.toFixed(6)}</small>
          {!userId && request.state !== "closed" && (
            <div className="row wrap">
              {request.state === "pending" && <button className="plain" disabled={mutation.pending} onClick={() =>
                void mutation.run(() => reviewReliefRequest(request.id, "reviewed"), refresh, "Request reviewed.")}>Mark reviewed</button>}
              <button className="plain" disabled={mutation.pending} onClick={() =>
                void mutation.run(() => reviewReliefRequest(request.id, "closed"), refresh, "Request closed.")}>Close request</button>
            </div>
          )}
        </article>
      ))}
      {mutation.message && <DataNotice error={mutation.message.error}>{mutation.message.text}</DataNotice>}
    </section>
  );
}

export function CitizenTools({ userId }: { userId: string }) {
  return <div className="split mt-4"><CitizenProfile userId={userId} /><ReliefRequestQueue userId={userId} /></div>;
}
