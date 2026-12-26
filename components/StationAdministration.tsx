"use client";
import {useCivic} from "./Civic";
import { AnimatedDisclosure } from "./Disclosure";
import { CustomSelect } from "./CustomSelect";

import { useState, useCallback, type FormEvent } from "react";
import type { PublicStation } from "@/lib/types";
import type { ReliefPartner } from "@/lib/database.types";
import {
  assignOperator,
  getPartners,
  getStationOperations,
  listOperators,
  savePartner,
  saveStationDetails,
  saveStationOperations,
} from "@/lib/operations";
import { usePreview } from "./demo/Preview";
import { useOperation } from "./useOperation";
import { useActionId, useMutation } from "./useMutation";
import { DataNotice } from "./DataNotice";
import { stamp } from "./demo/fixtures";

export function StationDetailsForm({ station, admin }: { station?: PublicStation; admin?: boolean }) {
  const { live, setCamps } = usePreview();
  const mutation = useMutation();
  const idFor = useActionId();

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const form = event.currentTarget;
    const fields = new FormData(form);
    const read = (name: string) => String(fields.get(name) ?? "").trim();
    const payload = {
      version: station?.version ?? null,
      hours: read("hours"),
      name: read("name"),
      kind: read("kind"),
      area: read("area"),
      address: read("address"),
      lat: Number(read("lat")),
      lng: Number(read("lng")),
    };
    if (!live) {
      if (!station || admin) return;
      const { lat, lng, name, area, hours } = payload;
      const moved = station.lat !== lat || station.lng !== lng;

      setCamps((rows) =>
        rows.map((row) =>
          row.id !== station.id
            ? row
            : {
                ...row,
                name,
                area,
                hours,
                point: [lat, lng],
                age: moved ? null : row.age,
                checkedAt: moved ? undefined : row.checkedAt,
                previewRecord: {
                  ...station,
                  name,
                  area,
                  hours,
                  lat,
                  lng,
                  address: read("address"),
                  kind: read("kind"),
                  version: station.version + 1,
                },
              },
        ),
      );
      form.closest("dialog")?.close();
      return;
    }
    const id = station?.id ?? idFor(payload);
    const saved = await mutation.run(
      () => saveStationDetails({ id, ...payload }),
      live.refresh,
      "Station details saved.",
    );
    if (saved && station && !admin) form.closest("dialog")?.close();
    if (saved && !station) {
      idFor({ completed: id });
      form.reset();
    }
  }

  return (
    <AnimatedDisclosure className="entry" label={station ? "Edit station details" : "Register a station"}>
      <form className="stack mt-4" key={station?.version} onSubmit={save}>
        <label className="field">
          Name
          <input name="name" defaultValue={station?.name} required minLength={2} maxLength={100} />
        </label>
        <label className="field">
          Site type
          <input name="kind" defaultValue={station?.kind} required minLength={2} maxLength={60} />
        </label>
        <label className="field">
          Area
          <input name="area" defaultValue={station?.area} required minLength={2} maxLength={100} />
        </label>
        <label className="field">
          Public address
          <input name="address" defaultValue={station?.address} required minLength={2} maxLength={200} />
        </label>
        <div className="row wrap">
          <label className="field">
            Latitude
            <input
              type="number"
              name="lat"
              defaultValue={station?.lat}
              required
              step="any"
              min="24.70"
              max="25.20"
            />
          </label>
          <label className="field">
            Longitude
            <input
              type="number"
              name="lng"
              defaultValue={station?.lng}
              required
              step="any"
              min="66.85"
              max="67.35"
            />
          </label>
        </div>

        <label className="field">
          Operating hours (PKT)
          <input name="hours" defaultValue={station?.hours} required maxLength={100} />
        </label>
        {station && !admin && <small>Moving the map pin requires a new availability check.</small>}
        <button className="btn outline" disabled={mutation.pending}>
          Save station details
        </button>
        {mutation.message && <DataNotice error={mutation.message.error}>{mutation.message.text}</DataNotice>}
      </form>
    </AnimatedDisclosure>
  );
}

export function StationOccupancy({ stationId }: { stationId: string }) {
  const load = useCallback(() => getStationOperations(stationId), [stationId]);
  const { data, error, refresh } = useOperation(load);
  const mutation = useMutation();

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const capacity = Number(fields.get("capacity"));
    const occupancy = Number(fields.get("occupancy"));
    await mutation.run(() => saveStationOperations({ stationId, capacity, occupancy }), refresh, "Camp occupancy updated.");
  }

  return (
    <section className="entry stack">
      <h2>Camp capacity and occupancy</h2>
      {error && <DataNotice error retry={() => void refresh()}>{error}</DataNotice>}
      {data === undefined && !error && <DataNotice loading>Loading occupancy…</DataNotice>}
      {data !== undefined && (
        <form className="stack" onSubmit={save}>
          {data && <p>{data.occupancy} of {data.capacity} places occupied · {stamp(data.updated_at)}</p>}
          {!data && <p>Camp capacity has yet to be recorded.</p>}
          <label className="field">Capacity<input type="number" name="capacity" required min="1" max="100000" defaultValue={data?.capacity} /></label>
          <label className="field">Current occupancy<input type="number" name="occupancy" required min="0" max="100000" defaultValue={data?.occupancy} /></label>
          <button className="btn outline" disabled={mutation.pending}>Save occupancy</button>
        </form>
      )}
      {mutation.message && <DataNotice error={mutation.message.error}>{mutation.message.text}</DataNotice>}
    </section>
  );
}

export function OperatorAssignments() {
  const { camps, live } = usePreview();
  const {data:civic}=useCivic();
  const { data, error, refresh } = useOperation(listOperators);
  const [query, search] = useState("");
  const matches = data?.filter((operator) => {
    const name = camps.find((c) => c.id === operator.station_id)?.name ?? "Unassigned";
    return ((civic.operators?.find(p=>p.id===operator.user_id)?.name??"Operator") + " " + name).toLowerCase().includes(query.trim().toLowerCase());
  });
  const mutation = useMutation();

  async function save(event: FormEvent<HTMLFormElement>, userId: string) {
    event.preventDefault();
    const stationId = String(new FormData(event.currentTarget).get("station"));
    await mutation.run(() => assignOperator(userId, stationId), refresh, "Operator assignment saved.");
  }

  return (
    <section className="stack">
      <h2>Operator assignments</h2>
      <label className="field">Find operator or station<input type="search" value={query} onChange={e=>search(e.target.value)}/></label>
      {data?.length && !matches?.length ? <p>No matching assignments.</p>:null}
      {error && <DataNotice error retry={() => void refresh()}>{error}</DataNotice>}
      {!data && !error && <DataNotice loading>Loading operators…</DataNotice>}
      {data?.length === 0 && <p>No operator accounts are provisioned.</p>}
      {matches?.map((operator) => (
        <form className="entry stack" key={operator.user_id} onSubmit={(event) => void save(event, operator.user_id)}>
          <label className="field">Station for {civic.operators?.find(p=>p.id===operator.user_id)?.name??"operator"}
            <CustomSelect name="station" required defaultValue={operator.station_id ?? ""} disabled={!live?.data.relief.data}>
              <option value="">Select station</option>
              {camps.map((station) => <option value={station.id} key={station.id}>{station.name}</option>)}
            </CustomSelect>
          </label>
          <button className="btn outline" disabled={mutation.pending || !live?.data.relief.data}>Save assignment</button>
        </form>
      ))}
      {mutation.message && <DataNotice error={mutation.message.error}>{mutation.message.text}</DataNotice>}
    </section>
  );
}

const categories = ["community", "nonprofit", "government", "business"] as const;
function PartnerForm({ partner, refresh }: { partner?: ReliefPartner; refresh: () => Promise<void> }) {
  const { camps } = usePreview();
  const mutation = useMutation();
  const idFor = useActionId();

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const fields = new FormData(form);
    const category = categories.find((value) => value === fields.get("category"));
    if (!category) return;
    const input = { name: String(fields.get("name")).trim(), category, stationId: String(fields.get("station")) || null, active: fields.has("active") };
    const id = partner?.id ?? idFor(input);
    if (await mutation.run(() => savePartner({ id, ...input }, Boolean(partner)), refresh, "Partner saved.") && !partner) {
      idFor({ completed: id });
      form.reset();
    }
  }

  return (
    <AnimatedDisclosure className="entry" label={partner ? partner.name + (partner.active ? "" : " · Inactive") : "Add partner organization"}>
      <form className="stack mt-4" onSubmit={submit}>
        <label className="field">Organization name<input name="name" defaultValue={partner?.name} required minLength={2} maxLength={100} /></label>
        <label className="field">Organization type<CustomSelect name="category" defaultValue={partner?.category}>
          {categories.map((category) => <option key={category} value={category}>{category}</option>)}
        </CustomSelect></label>
        <label className="field">Associated station<CustomSelect name="station" defaultValue={partner?.stationId ?? ""}>
          <option value="">Unassigned</option>
          {camps.map((station) => <option value={station.id} key={station.id}>{station.name}</option>)}
        </CustomSelect></label>
        <label className="row"><input type="checkbox" name="active" defaultChecked={partner?.active ?? true} /> Active partner</label>
        <button className="btn outline" disabled={mutation.pending}>Save partner</button>
        {mutation.message && <DataNotice error={mutation.message.error}>{mutation.message.text}</DataNotice>}
      </form>
    </AnimatedDisclosure>
  );
}

export function PartnerDirectory() {
  const { data, error, refresh } = useOperation(getPartners);
  return (
    <section className="stack">
      <h2>Relief partner organizations</h2>
      {error && <DataNotice error retry={() => void refresh()}>{error}</DataNotice>}
      {!data && !error && <DataNotice loading>Loading partners…</DataNotice>}
      {data?.length === 0 && <p>No partner organizations have been entered.</p>}
      {data && <PartnerForm refresh={refresh} />}
      {data?.map(({ station_id: stationId, ...partner }) => <PartnerForm key={partner.id} partner={{ ...partner, stationId }} refresh={refresh} />)}
    </section>
  );
}
