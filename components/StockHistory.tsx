"use client";
import { AnimatedDisclosure } from "./Disclosure";

import { useCallback, useState } from "react";
import { getStockHistory, stockHistoryPageSize } from "@/lib/stock";
import { DataNotice } from "./DataNotice";
import { stamp, titleCase } from "./demo/fixtures";
import { useOperation } from "./useOperation";

function MovementPage({ stationId, stationName }: { stationId?: string; stationName: (id: string) => string }) {
  const [page, setPage] = useState(0);
  const load = useCallback(() => getStockHistory(stationId, page), [stationId, page]);
  const { data, error, refresh } = useOperation(load);

  return (
    <div className="stack mt-4">
      {error && <DataNotice error retry={() => void refresh()}>{error}</DataNotice>}
      {!data && !error && <DataNotice loading>Loading stock movements…</DataNotice>}
      {data?.length === 0 && <p>No movements on this page.</p>}
      {data && data.length > 0 && (
        <ul>{data.map((movement) => (
          <li key={movement.id}>
            {!stationId && stationName(movement.station_id) + " · "}
            {movement.item === "water_l" ? "Water · litres" : "ORS · sachets"} · {titleCase(movement.kind)}
            {" · "}{movement.delta > 0 ? "+" : ""}{movement.delta} · {stamp(movement.at)}
          </li>
        ))}</ul>
      )}
      <div className="row wrap">
        <button type="button" className="plain" disabled={page === 0} onClick={() => setPage((value) => value - 1)}>Newer</button>
        <span>Page {page + 1}</span>
        <button type="button" className="plain" disabled={data?.length !== stockHistoryPageSize} onClick={() => setPage((value) => value + 1)}>Older</button>
        <button type="button" className="plain" onClick={() => void refresh()}>Refresh movement history</button>
      </div>
    </div>
  );
}

export function StockHistory({ stationId, stationName }: { stationId?: string; stationName: (id: string) => string }) {
  const [open, setOpen] = useState(false);
  return (
    <AnimatedDisclosure className="entry" label="Stock movement history" onChange={setOpen}>
      {open && <MovementPage stationId={stationId} stationName={stationName} />}
    </AnimatedDisclosure>
  );
}
