import type { Inventory, StockMovement } from "../database.types";

const hourMs = 3_600_000;

export function getStockForecast(stock: Inventory, movements: readonly StockMovement[], nowMs = Date.now()) {
  const start = nowMs - 2 * hourMs;
  const usage = movements.filter((movement) => {
    const time = Date.parse(movement.at);
    return movement.stationId === stock.stationId && movement.item === stock.item && movement.kind === "usage"
      && movement.delta < 0 && time >= start && time <= nowMs;
  });

  const totalUsed = usage.reduce((total, movement) => total - movement.delta, 0);
  const rate = Date.parse(stock.trackedSince) <= start && usage.length >= 2 && totalUsed > 0 ? totalUsed / 2 : null;
  const runwayH = rate === null ? null : stock.qty / rate;
  const eta = stock.nextSupplyAt ? (Date.parse(stock.nextSupplyAt) - nowMs) / hourMs : NaN;
  const horizonH = Number.isFinite(eta) && eta > 0 ? eta : null;
  const shortfall = rate !== null && horizonH !== null ? Math.max(0, Math.ceil(rate * horizonH - stock.qty)) : null;

  return { rate, runwayH, horizonH, shortfall, lowStock: stock.qty <= stock.lowQty };
}
