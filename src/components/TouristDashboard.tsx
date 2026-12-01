"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { GeoMap } from "@/components/GeoMap";
import {
  ActivityIcon,
  AlertIcon,
  CheckIcon,
  ClockIcon,
  MapPinIcon,
  NavigationIcon,
  PauseIcon,
  PlayIcon,
  RefreshIcon,
  SirenIcon,
} from "@/components/Icons";
import { SosDialog } from "@/components/SosDialog";
import { StatusPill } from "@/components/StatusPill";
import { ToastStack } from "@/components/ToastStack";
import { useToasts } from "@/hooks/useToasts";
import { apiFetch, postJson } from "@/lib/client-api";
import { SIMULATION_PRESETS } from "@/lib/constants";
import {
  evaluateZones,
  formatCoordinates,
  formatDistance,
  haversineDistanceMeters,
} from "@/lib/geo";
import { clockTime, relativeTime } from "@/lib/format";
import type {
  Coordinates,
  GeoFence,
  Incident,
  LocationUpdate,
  SessionUser,
  ZoneStatus,
} from "@/lib/types";

interface TouristDashboardProps {
  user: SessionUser;
}

interface LocationPayload {
  position: Coordinates;
  accuracyMeters: number;
  source: "gps" | "simulated";
}

interface LocationResponse {
  latest: LocationUpdate;
  zones: ZoneStatus[];
  autoCreated: string[];
  activeIncidents: number;
}

function isActive(incident: Incident): boolean {
  return ["New", "Acknowledged", "In Progress"].includes(incident.status);
}

function permissionLabel(state: string): string {
  switch (state) {
    case "granted":
      return "Permission granted";
    case "denied":
      return "Permission denied";
    case "prompt":
      return "Permission required";
    default:
      return "Permission unknown";
  }
}

export function TouristDashboard({ user }: TouristDashboardProps) {
  const { toasts, push, dismiss } = useToasts();

  const [geofences, setGeofences] = useState<GeoFence[]>([]);
  const [position, setPosition] = useState<Coordinates | null>(null);
  const [accuracy, setAccuracy] = useState(50);
  const [zoneStatuses, setZoneStatuses] = useState<ZoneStatus[]>([]);
  const [incidents, setIncidents] = useState<Incident[]>([]);
  const [tracking, setTracking] = useState(false);
  const [permission, setPermission] = useState("unknown");
  const [locationError, setLocationError] = useState("");
  const [lastSent, setLastSent] = useState<string | null>(null);
  const [sosOpen, setSosOpen] = useState(false);
  const [sendingSos, setSendingSos] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const watchIdRef = useRef<number | null>(null);
  const latestRef = useRef<LocationPayload | null>(null);
  const lastSubmitRef = useRef(0);
  const lastSubmittedPositionRef = useRef<Coordinates | null>(null);

  const sendLocation = useCallback(
    async (payload: LocationPayload, force = false) => {
      const now = Date.now();
      const previous = lastSubmittedPositionRef.current;
      const moved = previous
        ? haversineDistanceMeters(payload.position, previous)
        : Number.POSITIVE_INFINITY;

      if (!force && now - lastSubmitRef.current < 10_000 && moved < 25) return;

      lastSubmitRef.current = now;
      lastSubmittedPositionRef.current = payload.position;

      try {
        const result = await postJson<LocationResponse>("/api/location", {
          latitude: payload.position.latitude,
          longitude: payload.position.longitude,
          accuracyMeters: payload.accuracyMeters,
          capturedAt: new Date().toISOString(),
          source: payload.source,
        });
        setZoneStatuses(result.zones);
        setLastSent(result.latest.receivedAt);

        if (result.autoCreated.length > 0) {
          push(
            "error",
            "Automatic alert created — you entered a restricted geo-fence.",
          );
        }
      } catch (caught) {
        push(
          "error",
          caught instanceof Error
            ? `Location sync failed: ${caught.message}`
            : "Location sync failed.",
        );
      }
    },
    [push],
  );

  const refreshIncidents = useCallback(async (silent = true) => {
    if (!silent) setRefreshing(true);
    try {
      const result = await apiFetch<{ incidents: Incident[] }>(
        "/api/incidents?limit=20",
      );
      setIncidents(result.incidents);
    } catch (caught) {
      if (!silent) {
        push(
          "error",
          caught instanceof Error ? caught.message : "Could not refresh incidents.",
        );
      }
    } finally {
      setRefreshing(false);
    }
  }, [push]);

  const stopTracking = useCallback(() => {
    if (watchIdRef.current !== null && typeof navigator !== "undefined") {
      navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
    }
    setTracking(false);
  }, []);

  const startTracking = useCallback(() => {
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      setLocationError("Geolocation is not available in this browser.");
      push("error", "Geolocation is not available in this browser.");
      return;
    }

    if (watchIdRef.current === null) {
      setLocationError("");
      const watchId = navigator.geolocation.watchPosition(
        (geolocationPosition) => {
          const payload: LocationPayload = {
            position: {
              latitude: geolocationPosition.coords.latitude,
              longitude: geolocationPosition.coords.longitude,
            },
            accuracyMeters: Math.round(geolocationPosition.coords.accuracy),
            source: "gps",
          };
          latestRef.current = payload;
          setPosition(payload.position);
          setAccuracy(payload.accuracyMeters);
          setPermission("granted");
          void sendLocation(payload);
        },
        (error) => {
          const messages: Record<number, string> = {
            1: "Location permission was denied. Enable it in your browser settings.",
            2: "Location is currently unavailable. Try again in an open area.",
            3: "Location request timed out. Tracking will keep retrying.",
          };
          const message = messages[error.code] ?? "Unable to read your location.";
          setLocationError(message);
          if (error.code === 1) setPermission("denied");
        },
        {
          enableHighAccuracy: true,
          maximumAge: 10_000,
          timeout: 12_000,
        },
      );
      watchIdRef.current = watchId;
      setTracking(true);
      push("info", "Location monitoring enabled.");
    }
  }, [push, sendLocation]);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      const [geofenceResult, incidentResult, latestResult] = await Promise.allSettled([
        apiFetch<{ geofences: GeoFence[] }>("/api/geofences"),
        apiFetch<{ incidents: Incident[] }>("/api/incidents?limit=20"),
        apiFetch<{ latest: LocationUpdate | null }>("/api/location"),
      ]);

      if (cancelled) return;
      if (geofenceResult.status === "fulfilled") {
        setGeofences(geofenceResult.value.geofences);
      }
      if (incidentResult.status === "fulfilled") {
        setIncidents(incidentResult.value.incidents);
      }
      if (
        latestResult.status === "fulfilled" &&
        latestResult.value.latest
      ) {
        const latest = latestResult.value.latest;
        const payload: LocationPayload = {
          position: {
            latitude: latest.latitude,
            longitude: latest.longitude,
          },
          accuracyMeters: latest.accuracyMeters,
          source: latest.source,
        };
        latestRef.current = payload;
        setPosition(payload.position);
        setAccuracy(payload.accuracyMeters);
        setLastSent(latest.receivedAt);
      }
    }

    void load();

    if (typeof navigator !== "undefined" && navigator.permissions?.query) {
      navigator.permissions
        .query({ name: "geolocation" as PermissionName })
        .then((status) => {
          if (!cancelled) setPermission(status.state);
          status.onchange = () => setPermission(status.state);
        })
        .catch(() => undefined);
    }

    const poll = window.setInterval(() => void refreshIncidents(), 5_000);
    return () => {
      cancelled = true;
      window.clearInterval(poll);
      stopTracking();
    };
  }, [refreshIncidents, stopTracking]);

  const liveZones = useMemo(() => {
    if (!position) return zoneStatuses;
    return evaluateZones(position, geofences, accuracy);
  }, [accuracy, geofences, position, zoneStatuses]);

  const activeIncident = incidents.find(isActive);
  const recentIncidents = incidents.filter((incident) => !isActive(incident)).slice(0, 3);
  const insideRestricted = liveZones.some(
    (zone) =>
      zone.inside &&
      (zone.fence.type === "danger" || zone.fence.type === "restricted"),
  );

  async function handleSimulation(preset: (typeof SIMULATION_PRESETS)[number]) {
    stopTracking();
    const payload: LocationPayload = {
      position: {
        latitude: preset.latitude,
        longitude: preset.longitude,
      },
      accuracyMeters: preset.accuracyMeters,
      source: "simulated",
    };
    latestRef.current = payload;
    setPosition(payload.position);
    setAccuracy(payload.accuracyMeters);
    setLocationError("");
    await sendLocation(payload, true);
    push("success", `Simulated location sent: ${preset.label}.`);
  }

  async function handleSos() {
    setSendingSos(true);
    try {
      let target = latestRef.current;

      if (!target) {
        const result = await apiFetch<{ latest: LocationUpdate | null }>(
          "/api/location",
        );
        if (result.latest) {
          target = {
            position: {
              latitude: result.latest.latitude,
              longitude: result.latest.longitude,
            },
            accuracyMeters: result.latest.accuracyMeters,
            source: result.latest.source,
          };
        }
      }

      if (!target) {
        throw new Error(
          "No location is available yet. Enable tracking or use a simulation preset first.",
        );
      }

      const result = await postJson<{ incident: Incident }>("/api/incidents", {
        latitude: target.position.latitude,
        longitude: target.position.longitude,
        accuracyMeters: target.accuracyMeters,
        emergencyType: "SOS",
        severity: "critical",
        source: "manual",
        notes: "SOS activated from the TourMate mobile console.",
      });

      setIncidents((current) => [
        result.incident,
        ...current.filter((item) => item.id !== result.incident.id),
      ]);
      setSosOpen(false);
      push(
        "success",
        result.incident.duplicateCount > 0
          ? "Existing SOS updated with your latest location."
          : "SOS sent. The responder dashboard has been notified.",
      );
    } catch (caught) {
      push(
        "error",
        caught instanceof Error ? caught.message : "SOS could not be sent.",
      );
    } finally {
      setSendingSos(false);
    }
  }

  async function handleCancel(incidentId: string) {
    try {
      const result = await postJson<{ incident: Incident }>(
        `/api/incidents/${incidentId}/cancel`,
        {},
      );
      setIncidents((current) =>
        current.map((item) =>
          item.id === incidentId ? result.incident : item,
        ),
      );
      push("success", "Alert cancelled and recorded as a false alarm.");
    } catch (caught) {
      push(
        "error",
        caught instanceof Error ? caught.message : "Could not cancel the alert.",
      );
    }
  }

  return (
    <>
      <div className="page-heading">
        <div>
          <span className="eyebrow">Tourist console</span>
          <h1>{user.name.split(" ")[0]}&apos;s safety overview</h1>
          <p>
            Location monitoring, geo-fence checks and emergency reporting in
            one place.
          </p>
        </div>
        <span className={`connection-chip ${tracking ? "online" : ""}`}>
          <span className="connection-dot" />
          {tracking ? "Tracking active" : "Tracking paused"}
        </span>
      </div>

      <section className="hero-grid">
        <div className="card status-card">
          <div className="card-topline">
            <span className="section-label"><ActivityIcon /> Monitoring status</span>
            <StatusPill
              label={activeIncident ? activeIncident.status : tracking ? "Monitoring" : "Paused"}
              tone={activeIncident ? "danger" : tracking ? "info" : "neutral"}
            />
          </div>

          <h2 className="status-title">
            {activeIncident
              ? "Emergency alert is active"
              : insideRestricted
                ? "Restricted zone detected"
                : tracking
                  ? "Your location is being monitored"
                  : "Monitoring is paused"}
          </h2>
          <p className="status-copy">
            {activeIncident
              ? "A responder has been notified. Keep this screen open and stay in a safe place if possible."
              : tracking
                ? "Updates are sent only when you move a meaningful distance, which helps protect battery life."
                : "Enable location monitoring or use a simulation preset to test the emergency flow."}
          </p>

          <div className="stat-row">
            <div>
              <small>Last sync</small>
              <strong>{lastSent ? relativeTime(lastSent) : "Not yet"}</strong>
            </div>
            <div>
              <small>Active alerts</small>
              <strong>{activeIncident ? "1" : "0"}</strong>
            </div>
            <div>
              <small>Geo-fences</small>
              <strong>{geofences.length}</strong>
            </div>
          </div>

          {activeIncident && (
            <div className="inline-alert">
              <AlertIcon />
              <div>
                <strong>
                  {activeIncident.emergencyType === "GEOFENCE"
                    ? `Automatic alert · ${activeIncident.geofenceName}`
                    : "Manual SOS alert"}
                </strong>
                <small>
                  Created {relativeTime(activeIncident.createdAt)} ·{" "}
                  {formatCoordinates(activeIncident)}
                </small>
              </div>
              {activeIncident.status === "New" && (
                <button
                  type="button"
                  className="text-button danger-text"
                  onClick={() => void handleCancel(activeIncident.id)}
                >
                  Cancel
                </button>
              )}
            </div>
          )}
        </div>

        <div className="card sos-card">
          <div className="sos-ring">
            <button
              type="button"
              className="sos-button"
              onClick={() => setSosOpen(true)}
              aria-label="Open emergency SOS confirmation"
            >
              <SirenIcon />
              <span>SOS</span>
            </button>
          </div>
          <h2>Need help now?</h2>
          <p>
            One confirmed step sends your latest location and an emergency
            alert to the control room.
          </p>
          <div className="sos-steps">
            <span><CheckIcon /> Confirm</span>
            <span><MapPinIcon /> Share location</span>
            <span><ActivityIcon /> Notify responder</span>
          </div>
        </div>
      </section>

      <section className="content-grid tourist-grid">
        <div className="card map-card">
          <div className="card-header">
            <div>
              <span className="section-label"><MapPinIcon /> Geo-fence map</span>
              <h3>Safety zones around you</h3>
            </div>
            <span className="muted-badge">
              {position ? formatCoordinates(position) : "No location yet"}
            </span>
          </div>

          <GeoMap
            geofences={geofences}
            position={position}
            accuracyMeters={accuracy}
            incidents={incidents.filter(isActive)}
          />

          <div className="zone-list">
            {liveZones.length === 0 ? (
              <p className="empty-copy">
                Zone status will appear after a location update.
              </p>
            ) : (
              liveZones.slice(0, 5).map((zone) => (
                <div className="zone-row" key={zone.fence.id}>
                  <i
                    className="zone-color"
                    style={{ backgroundColor: zone.fence.color }}
                  />
                  <div className="zone-copy">
                    <strong>{zone.fence.name}</strong>
                    <small>
                      {formatDistance(zone.distanceMeters)} from centre
                      {zone.nearBoundary && " · near boundary"}
                      {zone.confidence === "low" && " · low GPS confidence"}
                    </small>
                  </div>
                  <StatusPill
                    label={zone.inside ? "Inside" : "Outside"}
                    tone={
                      zone.inside
                        ? zone.fence.type === "safe"
                          ? "success"
                          : "danger"
                        : "neutral"
                    }
                  />
                </div>
              ))
            )}
          </div>
        </div>

        <div className="stack">
          <div className="card location-card">
            <div className="card-header">
              <div>
                <span className="section-label"><NavigationIcon /> Location</span>
                <h3>Latest position</h3>
              </div>
              <button
                type="button"
                className="icon-button"
                onClick={() => void refreshIncidents(false)}
                disabled={refreshing}
                aria-label="Refresh status"
                title="Refresh status"
              >
                <RefreshIcon className={refreshing ? "spin" : ""} />
              </button>
            </div>

            <div className="coord-grid">
              <div>
                <small>Latitude</small>
                <strong>{position ? position.latitude.toFixed(5) : "—"}</strong>
              </div>
              <div>
                <small>Longitude</small>
                <strong>{position ? position.longitude.toFixed(5) : "—"}</strong>
              </div>
              <div>
                <small>Accuracy</small>
                <strong>{position ? `±${Math.round(accuracy)} m` : "—"}</strong>
              </div>
              <div>
                <small>Updated</small>
                <strong>{lastSent ? clockTime(lastSent) : "—"}</strong>
              </div>
            </div>

            <div className="permission-row">
              <StatusPill
                label={permissionLabel(permission)}
                tone={
                  permission === "granted"
                    ? "success"
                    : permission === "denied"
                      ? "danger"
                      : "neutral"
                }
              />
              <div className="button-row">
                <button
                  type="button"
                  className={`primary-button small ${tracking ? "is-active" : ""}`}
                  onClick={tracking ? stopTracking : startTracking}
                >
                  {tracking ? <PauseIcon /> : <PlayIcon />}
                  {tracking ? "Stop" : "Start tracking"}
                </button>
              </div>
            </div>

            {locationError && (
              <div className="form-error compact" role="alert">
                <AlertIcon /> {locationError}
              </div>
            )}

            <div className="simulation-block">
              <div className="simulation-head">
                <ClockIcon />
                <strong>Test without travelling</strong>
                <small>Simulated updates</small>
              </div>
              <div className="preset-grid">
                {SIMULATION_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    className="preset-button"
                    onClick={() => void handleSimulation(preset)}
                  >
                    <strong>{preset.label}</strong>
                    <small>{preset.detail}</small>
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="card incident-card">
            <div className="card-header">
              <div>
                <span className="section-label"><SirenIcon /> Incidents</span>
                <h3>Alert status</h3>
              </div>
              <span className="muted-badge">{incidents.length} total</span>
            </div>

            {activeIncident ? (
              <div className="incident-detail">
                <div className="incident-detail-head">
                  <StatusPill label={activeIncident.status} />
                  <strong>
                    {activeIncident.emergencyType === "GEOFENCE"
                      ? "Geo-fence alert"
                      : "Emergency SOS"}
                  </strong>
                </div>
                <p>
                  {activeIncident.geofenceName ??
                    "Your latest location was shared with the control room."}
                </p>
                <ol className="timeline">
                  <li className="done"><span /> Request created</li>
                  <li className={activeIncident.status !== "New" ? "done" : ""}>
                    <span /> Responder notified
                  </li>
                  <li className={activeIncident.status === "In Progress" ? "active" : ""}>
                    <span /> Action in progress
                  </li>
                  <li className={["Resolved", "Closed"].includes(activeIncident.status) ? "done" : ""}>
                    <span /> Resolved
                  </li>
                </ol>
                <div className="incident-meta">
                  <small>Alerts sent: {activeIncident.alerts.length}</small>
                  <small>Updated {relativeTime(activeIncident.updatedAt)}</small>
                </div>
              </div>
            ) : (
              <div className="empty-state">
                <CheckIcon />
                <strong>No active incidents</strong>
                <p>Your emergency flow is ready when you need it.</p>
              </div>
            )}

            {recentIncidents.length > 0 && (
              <div className="recent-list">
                <span className="mini-label">Recent</span>
                {recentIncidents.map((incident) => (
                  <div className="recent-row" key={incident.id}>
                    <span>{incident.emergencyType}</span>
                    <small>{relativeTime(incident.createdAt)}</small>
                    <StatusPill label={incident.status} />
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </section>

      <SosDialog
        open={sosOpen}
        sending={sendingSos}
        position={position}
        onCancel={() => setSosOpen(false)}
        onConfirm={() => void handleSos()}
      />
      <ToastStack toasts={toasts} onDismiss={dismiss} />
    </>
  );
}
