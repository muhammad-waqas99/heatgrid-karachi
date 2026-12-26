import { freshMinutes, staleMinutes } from "@/lib/engine/stations";
import { createDevelopmentFixtures } from "@/lib/fixtures/development";
import {
  reportCategories,
  type PublicStation,
  type ReportCategory,
  type ReportStatus,
  type CleanupStatus,
} from "@/lib/types";

export type Point = [number, number];
export type Layer = "Water" | "Shade" | "Waste" | "Cleanups";

export interface Place {
  id: string;
  name: string;
  area: string;
  point: Point;
}

export interface Station extends Place {
  water: boolean | null;
  shade: boolean | null;
  record?: PublicStation;
  previewRecord?: PublicStation;
  syncStale?: boolean;
  open: boolean;
  age: number | null;
  source: PublicStation["source"];
  state: PublicStation["status"];
  checkedAt?: number;
  hours: string;
}

export interface Report extends Place {
  previewPhotos?: Blob[];
  severity: string;
  version?: number;
  isDemo?: boolean;
  description: string;
  status: Capitalize<ReportStatus>;
  own?: boolean;
  created: string;
  updated: string;
}

export interface Cleanup extends Place {
  report: string | null;
  version?: number;
  isDemo?: boolean;
  start: string;
  end: string;
  capacity: number;
  count: number;
  joined: boolean;
  status: Capitalize<CleanupStatus>;
  summary?: string;
}

export const center: Point = [24.869, 67.043];

export const reportLabels: Record<ReportCategory, string> = {
  garbage_accumulation: "Garbage accumulation",
  illegal_dumping: "Illegal dumping",
  blocked_drainage: "Blocked drainage",
  public_space_cleanliness: "Public-space cleanliness",
  water_station_hygiene: "Water-station hygiene",
};
export const categories = reportCategories.map((category) => reportLabels[category]);

export function titleCase<T extends string>(text: T) {
  return (text.charAt(0).toUpperCase() + text.slice(1)) as Capitalize<T>;
}

export function createPreview(start: number) {
  const { relief, city, admin, operator, weather } = createDevelopmentFixtures(new Date(start));
  const stations: Station[] = relief.stations.map((item) => {
    const checked = item.checkedAt ? Date.parse(item.checkedAt) : NaN;
    return {
      previewRecord: item,
      id: item.id,
      name: item.name,
      area: item.area,
      point: [item.lat, item.lng],
      source: item.source,
      state: item.status,
      hours: item.hours,
      water: item.water,
      shade: item.shade === true || item.cooling === true ? true : (item.shade ?? item.cooling),
      open: item.status === "open",
      checkedAt: Number.isFinite(checked) ? checked : undefined,
      age: checked <= start ? Math.floor((start - checked) / 60000) : null,
    };
  });
  const reports: Report[] = admin.reports.map((item) => {
    const publicItem = city.publicLayers.reports.find((report) => report.id === item.id);
    const place = publicItem ?? item;
    const event = city.publicLayers.cleanups.find((event) => event.reportId === item.id);
    return {
      id: item.id,
      name: reportLabels[item.category],
      area: event?.venue ?? "Karachi",
      point: [Number(place.lat.toFixed(3)), Number(place.lng.toFixed(3))],
      severity: titleCase(item.severity),
      status: titleCase(item.status),
      own: city.citizenActivity.reports.some((report) => report.id === item.id),
      description: item.description,
      created: item.createdAt,
      updated: item.updatedAt,
    };
  });
  const events: Cleanup[] = city.publicLayers.cleanups.map((item) => ({
    id: item.id,
    report: item.reportId,
    name: item.title,
    area: item.venue,
    point: [item.lat, item.lng],
    start: item.startsAt,
    end: item.endsAt,
    capacity: item.capacity,
    count: item.joinedCount,
    joined: city.citizenActivity.memberships.some(
      (entry) => entry.eventId === item.id && entry.state === "joined",
    ),
    status: titleCase(item.status),
    summary: item.summary ?? undefined,
  }));
  return { stations, reports, events, weather, assignedId: operator.station.id };
}

export function checkLabel(camp: Station) {
  return (
    (camp.source === "operator"
      ? "Operator"
      : camp.record && !camp.record.isDemo
        ? "Initial record"
        : "Sample") +
    " · " +
    (camp.age === null ? "No check" : camp.age >= 1440 ? Math.floor(camp.age / 1440) + " d ago" : camp.age >= 60 ? Math.floor(camp.age / 60) + " h ago" : camp.age + " min ago")
  );
}

export function inKarachi([lat, lng]: Point) {
  return lat >= 24.7 && lat <= 25.2 && lng >= 66.85 && lng <= 67.35;
}

export function distance(a: Point, b: Point) {
  const rad = Math.PI / 180;
  const value =
    Math.sin(((b[0] - a[0]) * rad) / 2) ** 2 +
    Math.cos(a[0] * rad) * Math.cos(b[0] * rad) * Math.sin(((b[1] - a[1]) * rad) / 2) ** 2;
  return 12742000 * Math.asin(Math.sqrt(value));
}

export function metres(value: number) {
  return value < 1000 ? Math.round(value) + " m" : (value / 1000).toFixed(1) + " km";
}

export function stamp(date: string) {
  return (
    new Date(date).toLocaleString("en-GB", {
      timeZone: "Asia/Karachi",
      day: "numeric",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      hour12: true,
    }) + " PKT"
  );
}

export function available(station: Station) {
  return (
    !station.syncStale &&
    station.open &&
    station.age !== null &&
    station.age < freshMinutes &&
    (station.water === true || station.shade === true)
  );
}

export function status(station: Station) {
  if (station.state === "unconfirmed") return "Unconfirmed";
  if (station.state === "temporary") return "Temporary";
  if (!station.open) return "Closed";
  if (station.age === null) return "Unconfirmed";
  if (station.syncStale || station.age >= staleMinutes) return "Stale";
  return station.age >= freshMinutes ? "Check first" : "Open";
}
