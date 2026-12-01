import type { Coordinates, GeoFence, ZoneStatus } from "@/lib/types";

const EARTH_RADIUS_METERS = 6_371_000;
const METERS_PER_DEGREE_LAT = 111_320;

export function toRadians(value: number): number {
  return (value * Math.PI) / 180;
}

export function haversineDistanceMeters(a: Coordinates, b: Coordinates): number {
  const dLat = toRadians(b.latitude - a.latitude);
  const dLng = toRadians(b.longitude - a.longitude);
  const lat1 = toRadians(a.latitude);
  const lat2 = toRadians(b.latitude);

  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;

  return 2 * EARTH_RADIUS_METERS * Math.asin(Math.sqrt(h));
}

export function locationConfidence(accuracyMeters: number): "high" | "medium" | "low" {
  if (accuracyMeters <= 50) return "high";
  if (accuracyMeters <= 150) return "medium";
  return "low";
}

export function evaluateZones(
  position: Coordinates,
  geofences: GeoFence[],
  accuracyMeters: number,
): ZoneStatus[] {
  const confidence = locationConfidence(accuracyMeters);

  return geofences
    .map((fence) => {
      const distanceMeters = haversineDistanceMeters(position, fence.center);
      const inside = distanceMeters <= fence.radiusMeters;
      const nearBoundary =
        Math.abs(distanceMeters - fence.radiusMeters) <= Math.max(accuracyMeters, 25);

      const isAlertZone = fence.type === "danger" || fence.type === "restricted";

      return {
        fence,
        distanceMeters,
        inside,
        nearBoundary,
        confidence,
        shouldAlert:
          isAlertZone && inside && !nearBoundary && confidence !== "low",
      };
    })
    .sort((a, b) => a.distanceMeters - b.distanceMeters);
}

export interface MapBounds {
  minLat: number;
  maxLat: number;
  minLng: number;
  maxLng: number;
}

export function getMapBounds(geofences: GeoFence[]): MapBounds {
  const points = geofences.flatMap((fence) => {
    const latDelta = fence.radiusMeters / METERS_PER_DEGREE_LAT;
    const lngDelta =
      fence.radiusMeters /
      (METERS_PER_DEGREE_LAT * Math.max(0.2, Math.cos(toRadians(fence.center.latitude))));

    return [
      {
        latitude: fence.center.latitude - latDelta,
        longitude: fence.center.longitude - lngDelta,
      },
      {
        latitude: fence.center.latitude + latDelta,
        longitude: fence.center.longitude + lngDelta,
      },
    ];
  });

  const lats = points.map((p) => p.latitude);
  const lngs = points.map((p) => p.longitude);
  const minLat = Math.min(...lats);
  const maxLat = Math.max(...lats);
  const minLng = Math.min(...lngs);
  const maxLng = Math.max(...lngs);
  const latPad = (maxLat - minLat) * 0.18;
  const lngPad = (maxLng - minLng) * 0.18;

  return {
    minLat: minLat - latPad,
    maxLat: maxLat + latPad,
    minLng: minLng - lngPad,
    maxLng: maxLng + lngPad,
  };
}

export function projectPoint(point: Coordinates, bounds: MapBounds) {
  const x = ((point.longitude - bounds.minLng) / (bounds.maxLng - bounds.minLng)) * 100;
  const y = (1 - (point.latitude - bounds.minLat) / (bounds.maxLat - bounds.minLat)) * 100;
  return {
    left: clamp(x, 0, 100),
    top: clamp(y, 0, 100),
  };
}

export function projectFence(fence: GeoFence, bounds: MapBounds) {
  const center = projectPoint(fence.center, bounds);
  const latDegrees = fence.radiusMeters / METERS_PER_DEGREE_LAT;
  const lngDegrees =
    fence.radiusMeters /
    (METERS_PER_DEGREE_LAT * Math.max(0.2, Math.cos(toRadians(fence.center.latitude))));

  return {
    ...center,
    width: clamp((lngDegrees * 2) / (bounds.maxLng - bounds.minLng) * 100, 2, 100),
    height: clamp((latDegrees * 2) / (bounds.maxLat - bounds.minLat) * 100, 2, 100),
  };
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function formatDistance(meters: number): string {
  if (meters < 1000) return `${Math.round(meters)} m`;
  return `${(meters / 1000).toFixed(1)} km`;
}

export function formatCoordinates(position: Coordinates): string {
  return `${position.latitude.toFixed(5)}, ${position.longitude.toFixed(5)}`;
}
