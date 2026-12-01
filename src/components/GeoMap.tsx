"use client";

import { useMemo, type CSSProperties } from "react";

import {
  clamp,
  getMapBounds,
  projectFence,
  projectPoint,
} from "@/lib/geo";
import type { Coordinates, GeoFence, Incident } from "@/lib/types";

interface GeoMapProps {
  geofences: GeoFence[];
  position?: Coordinates | null;
  accuracyMeters?: number;
  incidents?: Incident[];
  selectedIncidentId?: string | null;
  compact?: boolean;
}

const METERS_PER_DEGREE_LAT = 111_320;

export function GeoMap({
  geofences,
  position,
  accuracyMeters = 50,
  incidents = [],
  selectedIncidentId,
  compact = false,
}: GeoMapProps) {
  const bounds = useMemo(() => getMapBounds(geofences), [geofences]);

  const accuracyStyle = useMemo<CSSProperties | undefined>(() => {
    if (!position) return undefined;
    const latDelta = accuracyMeters / METERS_PER_DEGREE_LAT;
    const lngDelta =
      accuracyMeters /
      (METERS_PER_DEGREE_LAT *
        Math.max(0.2, Math.cos((position.latitude * Math.PI) / 180)));

    return {
      left: `${projectPoint(position, bounds).left}%`,
      top: `${projectPoint(position, bounds).top}%`,
      width: `${clamp((lngDelta * 2) / (bounds.maxLng - bounds.minLng) * 100, 3, 70)}%`,
      height: `${clamp((latDelta * 2) / (bounds.maxLat - bounds.minLat) * 100, 3, 70)}%`,
    };
  }, [accuracyMeters, bounds, position]);

  const pointStyle = position
    ? ({
        left: `${projectPoint(position, bounds).left}%`,
        top: `${projectPoint(position, bounds).top}%`,
      } as CSSProperties)
    : undefined;

  return (
    <div className={`geo-map ${compact ? "geo-map-compact" : ""}`.trim()}>
      <div className="map-grid" aria-hidden="true" />

      {geofences.map((fence) => {
        const projected = projectFence(fence, bounds);
        return (
          <div
            key={fence.id}
            className={`map-zone zone-${fence.type}`}
            style={{
              left: `${projected.left}%`,
              top: `${projected.top}%`,
              width: `${projected.width}%`,
              height: `${projected.height}%`,
              borderColor: fence.color,
              backgroundColor: `${fence.color}1f`,
            }}
            title={`${fence.name} · ${fence.radiusMeters} m radius`}
          >
            {!compact && <span className="zone-label">{fence.name}</span>}
          </div>
        );
      })}

      {incidents.map((incident) => {
        const markerStyle = {
          left: `${projectPoint(incident, bounds).left}%`,
          top: `${projectPoint(incident, bounds).top}%`,
        } as CSSProperties;
        return (
          <span
            key={incident.id}
            className={`map-incident ${selectedIncidentId === incident.id ? "selected" : ""}`}
            style={markerStyle}
            title={`${incident.emergencyType} · ${incident.status}`}
          />
        );
      })}

      {position && accuracyStyle && (
        <span className="map-accuracy" style={accuracyStyle} aria-hidden="true" />
      )}
      {position && pointStyle && (
        <span className="map-user" style={pointStyle} aria-label="Your latest location">
          <span className="map-user-core" />
        </span>
      )}

      <div className="map-legend">
        <span><i className="legend-dot legend-safe" /> Safe</span>
        <span><i className="legend-dot legend-warning" /> Caution</span>
        <span><i className="legend-dot legend-danger" /> Restricted</span>
      </div>
      <span className="map-note">Schematic map · not for navigation</span>
    </div>
  );
}
