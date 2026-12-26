"use client";

import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { getStockForecast } from "@/lib/engine/stock";
import type { Inventory } from "@/lib/database.types";
import type { StationStockSnapshot } from "@/lib/queries";
import { getSupplySnapshot, manageRestock, recordUsage } from "@/lib/stock";
import { getSupabaseBrowserClient } from "@/lib/supabase";
import { DataNotice } from "./DataNotice";
import { StockHistory } from "./StockHistory";
import { InventorySetup } from "./InventorySetup";
import { Glide } from "./Motion";
import { usePreview } from "./demo/Preview";
import { stamp } from "./demo/fixtures";
import { useActionId, useMutation } from "./useMutation";

const itemNames = { water_l: "Water · litres", ors_sachet: "ORS · sachets" } as const;
let channelNumber = 0;

function StockActions({
  stock,
  canRequest,
  suggested,
  refresh,
}: {
  stock: Inventory;
  canRequest: boolean;
  suggested: number;
  refresh: () => Promise<void>;
}) {
  const usageId = useActionId();
  const restockId = useActionId();
  const usage = useMutation();
  const restock = useMutation();

  async function useSupply(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const amount = Number(new FormData(form).get("amount"));
    const input = { stationId: stock.stationId, item: stock.item, amount };
    const id = usageId(input);
    if (await usage.run(() => recordUsage({ ...input, actionId: id }), refresh, "Usage recorded.")) {
      usageId({ completed: id });
      form.reset();
    }
  }

  async function requestSupply(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const amount = Number(new FormData(event.currentTarget).get("amount"));
    const input = { action: "request" as const, stationId: stock.stationId, item: stock.item, amount };
    const id = restockId(input);
    if (await restock.run(() => manageRestock({ ...input, id }), refresh, "Restock requested."))
      restockId({ completed: id });
  }

  return (
    <div className="split">
      <form className="stack" onSubmit={useSupply}>
        <label className="field">
          Quantity used
          <input type="number" min="1" max={stock.qty} name="amount" required />
        </label>
        <button className="btn outline" disabled={usage.pending || stock.qty === 0}>
          Record usage
        </button>
        {usage.message && <DataNotice error={usage.message.error}>{usage.message.text}</DataNotice>}
      </form>
      <form className="stack" onSubmit={requestSupply}>
        <label className="field">
          Quantity to request
          <input
            key={suggested}
            type="number"
            min="1"
            max="2147483647"
            name="amount"
            defaultValue={suggested}
            required
          />
        </label>
        <button className="btn outline" disabled={!canRequest || restock.pending}>
          Request restock
        </button>
        {!canRequest && <small>A restock request is already open.</small>}
        {restock.message && <DataNotice error={restock.message.error}>{restock.message.text}</DataNotice>}
      </form>
    </div>
  );
}

export function StockPanel({ stationId }: { stationId?: string }) {
  const { live, camps, clock } = usePreview();
  const [scope, show] = useState("Low stock");
  const [snapshot, setSnapshot] = useState<StationStockSnapshot>();
  const [error, setError] = useState("");
  const mutation = useMutation();
  const sequence = useRef(0);
  const auth = live?.auth.session;
  const userId = auth?.status === "authenticated" ? auth.profile.userId : null;
  const refresh = useCallback(async () => {
    if (!userId) return;
    const request = ++sequence.current;
    const result = await getSupplySnapshot(stationId);
    if (request !== sequence.current) return;
    if (result.ok) {
      setSnapshot(result.data);
      setError("");
    } else setError(result.error.message);
  }, [userId, stationId]);

  useEffect(() => {
    if (!userId) return;
    const firstRead = setTimeout(() => void refresh(), 0);
    const client = getSupabaseBrowserClient();
    const channel = client
      ?.channel(`heatgrid-staff-stock-${++channelNumber}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "inventory" }, () => void refresh())
      .on("postgres_changes", { event: "*", schema: "public", table: "restocks" }, () => void refresh())
      .subscribe();
    const poll = setInterval(() => {
      if (document.visibilityState === "visible") void refresh();
    }, 20_000);
    return () => {
      sequence.current += 1;
      clearTimeout(firstRead);
      clearInterval(poll);
      if (channel) void client?.removeChannel(channel);
    };
  }, [userId, refresh]);

  if (!live) return <p>Stock recording is available for authorized accounts in the live app.</p>;
  if (!snapshot && !error) return <DataNotice loading>Loading station supplies…</DataNotice>;

  async function updateRequest(id: string, action: "approve" | "reject" | "receive", amount: number) {
    await mutation.run(
      () => manageRestock(action === "receive" ? { id, action, amount } : { id, action }),
      async () => {
        await refresh();
        await live?.refresh();
      },
      action === "receive" ? "Stock receipt recorded." : "Restock decision saved.",
    );
  }

  const requests = snapshot?.restocks ?? [];
  const inventory = (snapshot?.inventory ?? []).filter(
    (stock) => stationId || scope === "All inventory" || stock.qty <= stock.lowQty,
  );
  const stationName = (id: string) => camps.find((camp) => camp.id === id)?.name ?? "Station";

  return (
    <section className="stack stock-panel">
      <div className="row between wrap">
        <h2>{stationId ? "Station supplies" : "Low stock and restocks"}</h2>
        <button className="plain" onClick={() => void refresh()}>
          Refresh stock
        </button>
      </div>
      {error && (
        <DataNotice error retry={() => void refresh()}>
          {error} {snapshot && "Showing last known stock."}
        </DataNotice>
      )}
      {!stationId && snapshot && <InventorySetup inventory={snapshot.inventory} refresh={refresh} />}
      {snapshot && !inventory.length && (
        <p>
          {stationId
            ? "No stock has been configured for this station."
            : scope === "All inventory"
              ? "No inventory has been configured."
              : "No tracked supplies are at or below their threshold."}
        </p>
      )}
      {!stationId && (
        <Glide selected={scope}>
          {["Low stock", "All inventory"].map((n) => (
            <button aria-pressed={scope === n} key={n} onClick={() => show(n)}>
              {n}
            </button>
          ))}
        </Glide>
      )}
      {!!inventory.length && (
        <div className="balances">
          {inventory.map((stock) => {
            const forecast = getStockForecast(stock, snapshot?.movements ?? [], clock);
            const hasOpenRequest = requests.some(
              (request) =>
                request.stationId === stock.stationId &&
                request.item === stock.item &&
                ["pending", "approved"].includes(request.state),
            );
            return (
              <article
                className="entry stack"
                data-low={forecast.lowStock}
                key={stock.stationId + stock.item}
              >
                <h3>
                  {stationId
                    ? itemNames[stock.item]
                    : stationName(stock.stationId) + " · " + itemNames[stock.item]}
                </h3>
                <div className="row between wrap">
                  <span className="balance">
                    {stock.qty} <small>in stock</small>
                  </span>
                  <span className={"status " + (forecast.lowStock ? "caution" : "good")}>
                    {forecast.lowStock ? "Low stock" : "Above threshold"}
                  </span>
                </div>
                <p>Low-stock threshold {stock.lowQty}</p>
                <small>
                  {forecast.rate === null
                    ? "Insufficient recent usage for an estimate"
                    : `Estimated usage ${forecast.rate.toFixed(1)}/hour · Runway ${forecast.runwayH?.toFixed(1)} hours`}
                  {forecast.shortfall !== null && ` · Shortfall before delivery ${forecast.shortfall}`}
                  {forecast.horizonH === null && " · Delivery time unavailable"}
                </small>
                {stock.nextSupplyAt && <small>Expected supply {stamp(stock.nextSupplyAt)}</small>}
                {stationId && (
                  <StockActions
                    stock={stock}
                    canRequest={!hasOpenRequest}
                    suggested={Math.max(1, forecast.shortfall ?? 1)}
                    refresh={async () => {
                      await refresh();
                      await live.refresh();
                    }}
                  />
                )}
              </article>
            );
          })}
        </div>
      )}
      {snapshot && <StockHistory stationId={stationId} stationName={stationName} />}
      <h3>Restock requests</h3>
      {snapshot && !requests.length && <p>No restock requests yet.</p>}
      {requests.map((request) => (
        <article className="entry stack" key={request.id}>
          <h4>
            {stationName(request.stationId)} · {itemNames[request.item]}
          </h4>
          <p>
            {request.amount} · {request.state} · {stamp(request.createdAt)}
          </p>
          {!stationId && request.state === "pending" && (
            <div className="row wrap">
              <button
                className="btn"
                disabled={mutation.pending}
                onClick={() => void updateRequest(request.id, "approve", request.amount)}
              >
                Approve
              </button>
              <button
                className="btn outline"
                disabled={mutation.pending}
                onClick={() => void updateRequest(request.id, "reject", request.amount)}
              >
                Reject
              </button>
            </div>
          )}
          {stationId && request.state === "approved" && (
            <button
              className="btn outline"
              disabled={mutation.pending}
              onClick={() => void updateRequest(request.id, "receive", request.amount)}
            >
              Confirm receipt of {request.amount}
            </button>
          )}
        </article>
      ))}
      {mutation.message && <DataNotice error={mutation.message.error}>{mutation.message.text}</DataNotice>}
    </section>
  );
}
