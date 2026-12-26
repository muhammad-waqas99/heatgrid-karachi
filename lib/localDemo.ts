export const demoEnabled = process.env.NEXT_PUBLIC_LOCAL_DEMO === "true";
const key = "heatgrid.local.preview";
export type DemoRole = "Guest" | "Admin" | "Operator" | "Citizen";
export function localDemo() {
  return (
    demoEnabled &&
    typeof window !== "undefined" &&
    ["localhost", "127.0.0.1", "[::1]"].includes(window.location.hostname)
  );
}
export function demoRole(): DemoRole | null {
  if (!localDemo()) return null;
  try {
    const value = sessionStorage.getItem(key);
    return value === "Guest" || value === "Admin" || value === "Operator" || value === "Citizen"
      ? value
      : null;
  } catch {
    return null;
  }
}
export function enterDemo(role: DemoRole, path: string) {
  if (!localDemo()) return;
  sessionStorage.setItem(key, role);
  window.location.replace(path);
}
export function exitDemo() {
  sessionStorage.removeItem(key);
  window.location.replace("/login");
}
