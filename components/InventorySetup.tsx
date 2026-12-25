"use client";
import { AnimatedDisclosure } from "./Disclosure";
import {CustomSelect} from "./CustomSelect";

import { useState, type FormEvent } from "react";
import type { Inventory } from "@/lib/database.types";
import { configureInventory } from "@/lib/operations";
import type { StockItem } from "@/lib/types";
import { usePreview } from "./demo/Preview";
import { useMutation } from "./useMutation";
import { DataNotice } from "./DataNotice";

export function InventorySetup({ inventory, refresh }: { inventory: readonly Inventory[]; refresh: () => Promise<void> }) {
  const { camps } = usePreview();
  const [stationId, setStationId] = useState("");
  const [item, setItem] = useState<StockItem>("water_l");
  const mutation = useMutation();
  const existing = inventory.find((stock) => stock.stationId === stationId && stock.item === item);
  const date = existing?.nextSupplyAt ? Date.parse(existing.nextSupplyAt) : NaN;
  const localEta = Number.isFinite(date) ? new Date(date + 5 * 3_600_000).toISOString().slice(0, 16) : "";

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const eta = String(fields.get("eta"));
    await mutation.run(() => configureInventory({
      station_id: stationId, item,
      initial_qty: Number(fields.get("initial") ?? 0),
      low_qty: Number(fields.get("threshold")),
      next_supply_at: eta ? new Date(eta + ":00+05:00").toISOString() : null,
    }), refresh, "Inventory settings saved.");
  }

  return (
    <AnimatedDisclosure className="entry" label="Configure station inventory">
      <form className="stack mt-4" onSubmit={save}>
        <label className="field">Supply station<CustomSelect required value={stationId} onChange={(event) => {
          setStationId(event.target.value);
          mutation.clear();
        }}>
          <option value="">Choose a station</option>
          {camps.map((station) => <option key={station.id} value={station.id}>{station.name}</option>)}
        </CustomSelect></label>
        <label className="field">Supply item<CustomSelect value={item} onChange={(event) => {
          setItem(event.target.value === "ors_sachet" ? "ors_sachet" : "water_l");
          mutation.clear();
        }}>
          <option value="water_l">Water · litres</option>
          <option value="ors_sachet">ORS · sachets</option>
        </CustomSelect></label>
        {stationId && <fieldset className="stack" key={stationId + item + existing?.updatedAt}>
          {!existing && <label className="field">Starting quantity<input type="number" name="initial" min="0" max="2147483647" required /></label>}
          {existing && <p>Current balance {existing.qty}. Use the usage and restock workflows to change the balance.</p>}
          <label className="field">Low-stock threshold<input type="number" name="threshold" min="0" max="2147483647" defaultValue={existing?.lowQty} required /></label>
          <label className="field">Next expected delivery (PKT)<input type="datetime-local" name="eta" defaultValue={localEta} /></label>
        </fieldset>}
        <button className="btn outline" disabled={!stationId || mutation.pending}>Save inventory setup</button>
      </form>
      {mutation.message && <DataNotice error={mutation.message.error}>{mutation.message.text}</DataNotice>}
    </AnimatedDisclosure>
  );
}
