"use client";

import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { usePreview } from "./demo/Preview";
import { stamp } from "./demo/fixtures";

export function DataNotice({
  children,
  error,
  loading,
  retry,
}: {
  children: ReactNode;
  error?: boolean;
  loading?: boolean;
  retry?: () => void;
}) {
  return (
    <div
      className={"feedback " + (error ? "error" : "info")}
      role={error ? "alert" : "status"}
      aria-busy={loading}
    >
      <span>{children}</span>
      {retry && (
        <button className="plain" onClick={retry}>
          Refresh data
        </button>
      )}
    </div>
  );
}

export function Caption() {
  const { live } = usePreview();
  if (!live)
    return (
      <>
        <span className="demo-tag">Demo preview</span> Changes reset on refresh
      </>
    );
  return (
    <>
      <span className="data-tag">Supabase source</span>{" "}
      {live.data.sync.lastSyncedAt && "Stations synced " + stamp(live.data.sync.lastSyncedAt)}
    </>
  );
}

export function WorkspaceNotice() {
  const { live, workspace } = usePreview();
  const path = usePathname();
  if (!live || ["/login", "/signup", "/trip", "/safety"].includes(path)) return null;
  const { data, admin, refresh } = live;
  const snapshots =
    path === "/operator" && workspace === "Operator"
      ? [data.relief]
      : path === "/admin" && workspace === "Admin"
        ? [data.relief, data.publicLayers, admin]
        : path === "/my-activity" && workspace === "Citizen"
          ? [data.ownActivity]
          : path === "/reports/new" && workspace === "Citizen"
            ? [data.relief]
            : path === "/cleanups" ||
                path.startsWith("/cleanups/") ||
                (path.startsWith("/reports/") && path !== "/reports/new")
              ? [data.publicLayers]
              : [];
  const error = snapshots.find((snapshot) => snapshot?.status === "error")?.error;
  if (data.sync.connection === "offline")
    return <DataNotice error>Offline. Showing any previously loaded data.</DataNotice>;
  if (error)
    return (
      <DataNotice error retry={() => void refresh()}>
        {error.message}
      </DataNotice>
    );
  if (snapshots.some((snapshot) => snapshot?.status === "loading"))
    return <DataNotice loading>Loading records…</DataNotice>;
  return null;
}
