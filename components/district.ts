import boundary from "./karachiEast.json";
import type { Point } from "./demo/fixtures";

export const eastBoundary = boundary as Point[];
export const eastCenter: Point = [24.875, 67.057];

export function inEast([lat, lng]: Point) {
  let inside = false;
  for (let i = 1; i < eastBoundary.length; i++) {
    const [a, b] = eastBoundary[i - 1];
    const [c, d] = eastBoundary[i];
    if (a > lat !== c > lat && lng < b + ((lat - a) * (d - b)) / (c - a)) inside = !inside;
  }
  return inside;
}
