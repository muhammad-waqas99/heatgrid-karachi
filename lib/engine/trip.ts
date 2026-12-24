import type { Coordinates, LngLat } from "../types";

const radians = Math.PI / 180;
const earthRadiusM = 6_371_000;

export function getRouteProximity(point: Coordinates, route: readonly LngLat[]) {
  if (route.length < 2) return null;

  const [lng, lat] = route[0];
  const lngScale = earthRadiusM * radians * Math.cos(lat * radians);
  const latScale = earthRadiusM * radians;
  const project = ([longitude, latitude]: LngLat) => ({
    x: (longitude - lng) * lngScale,
    y: (latitude - lat) * latScale,
  });
  const target = project([point.lng, point.lat]);
  let distanceAlongM = 0;
  let nearest: { offsetM: number; distanceAlongM: number } | null = null;

  for (let index = 1; index < route.length; index++) {
    const start = project(route[index - 1]);
    const end = project(route[index]);
    const dx = end.x - start.x;
    const dy = end.y - start.y;
    const lengthSquared = dx * dx + dy * dy;
    const length = Math.sqrt(lengthSquared);
    const projection = lengthSquared ? ((target.x - start.x) * dx + (target.y - start.y) * dy) / lengthSquared : 0;
    const t = Math.max(0, Math.min(1, projection));
    const offsetM = Math.hypot(target.x - start.x - t * dx, target.y - start.y - t * dy);

    if (!nearest || offsetM < nearest.offsetM) {
      nearest = { offsetM, distanceAlongM: distanceAlongM + t * length };
    }
    distanceAlongM += length;
  }

  return nearest;
}
