"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

import { GeoMap } from "@/components/GeoMap";
import {
  ActivityIcon,
  AlertIcon,
  BellIcon,
  CheckIcon,
  ChevronIcon,
  ClockIcon,
  NoteIcon,
  RefreshIcon,
  ServerIcon,
  UserIcon,
} from "@/components/Icons";
import { StatusPill } from "@/components/StatusPill";
import { ToastStack } from "@/components/ToastStack";
import { useToasts } from "@/hooks/useToasts";
import { apiFetch, patchJson } from "@/lib/client-api";
import { formatCoordinates } from "@/lib/geo";
import { clockTime, relativeTime } from "@/lib/format";
import type {
  AuditEvent,
  GeoFence,
  Incident,
  IncidentStatus,
  SessionUser,
} from "@/lib/types";

interface ResponderDashboardProps {
  user: SessionUser;
}

type Filter = "Active" | "All" | "Critical";

function isActive(incident: Incident): boolean {
  return ["New", "Acknowledged", "In Progress"].includes(incident.status);
}

export function ResponderDashboard({ user }: ResponderDashboardProps) {
  const { toasts, push, dismiss } = useToasts();

  const [incidents, setIncidents] = useState<Incident[]>([]);
  const [geofences, setGeofences] = useState<GeoFence[]>([]);
  const [events, setEvents] = useState<AuditEvent[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [filter, setFilter] = useState<Filter>("Active");
  const [note, setNote] = useState("");
  const [updating, setUpdating] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(
    async (silent = true) => {
      if (!silent) setRefreshing(true);
      const [incidentResult, geofenceResult, eventResult] =
        await Promise.allSettled([
          apiFetch<{ incidents: Incident[] }>("/api/incidents?limit=100"),
          apiFetch<{ geofences: GeoFence[] }>("/api/geofences"),
          apiFetch<{ events: AuditEvent[] }>("/api/events?limit=25"),
        ]);

      if (incidentResult.status === "fulfilled") {
        const next = incidentResult.value.incidents;
        setIncidents(next);
        setSelectedId((current) => {
          if (current && next.some((item) => item.id === current)) return current;
          return next.find(isActive)?.id ?? next[0]?.id ?? null;
        });
      }
      if (geofenceResult.status === "fulfilled") {
        setGeofences(geofenceResult.value.geofences);
      }
      if (eventResult.status === "fulfilled") {
        setEvents(eventResult.value.events);
      }
      if (!silent) setRefreshing(false);
    },
    [],
  );

  useEffect(() => {
    void load();
    const poll = window.setInterval(() => void load(), 4_000);
    return () => window.clearInterval(poll);
  }, [load]);

  const filteredIncidents = useMemo(() => {
    if (filter === "All") return incidents;
    if (filter === "Critical") {
      return incidents.filter((incident) => incident.severity === "critical");
    }
    return incidents.filter(isActive);
  }, [filter, incidents]);

  const selected = incidents.find((incident) => incident.id === selectedId) ?? null;

  const summary = useMemo(() => {
    const active = incidents.filter(isActive);
    const oneDayAgo = Date.now() - 86_400_000;
    return {
      active: active.length,
      critical: active.filter((incident) => incident.severity === "critical").length,
      acknowledged: active.filter((incident) => incident.status !== "New").length,
      resolvedToday: incidents.filter(
        (incident) =>
          ["Resolved", "Closed"].includes(incident.status) &&
          new Date(incident.updatedAt).getTime() > oneDayAgo,
      ).length,
    };
  }, [incidents]);

  async function updateIncident(patch: {
    status?: IncidentStatus;
    assignedTo?: string;
    notes?: string;
  }) {
    if (!selected) return;
    setUpdating(true);
    try {
      const result = await patchJson<{ incident: Incident }>(
        `/api/incidents/${selected.id}`,
        patch,
      );
      setIncidents((current) =>
        current.map((item) =>
          item.id === result.incident.id ? result.incident : item,
        ),
      );
      setNote("");
      push("success", "Incident updated and responder log recorded.");
    } catch (caught) {
      push(
        "error",
        caught instanceof Error ? caught.message : "Could not update the incident.",
      );
    } finally {
      setUpdating(false);
    }
  }

  const nextAction: { label: string; status: IncidentStatus } | null = (() => {
    if (!selected) return null;
    if (selected.status === "New") return { label: "Acknowledge", status: "Acknowledged" };
    if (selected.status === "Acknowledged") return { label: "Start response", status: "In Progress" };
    if (selected.status === "In Progress") return { label: "Mark resolved", status: "Resolved" };
    if (selected.status === "Resolved") return { label: "Close incident", status: "Closed" };
    return null;
  })();

  return (
    <>
      <div className="page-heading">
        <div>
          <span className="eyebrow">Responder console</span>
          <h1>Control room</h1>
          <p>
            Review incoming alerts, assign incidents and update their response
            status.
          </p>
        </div>
        <button
          type="button"
          className="secondary-button"
          onClick={() => void load(false)}
          disabled={refreshing}
        >
          <RefreshIcon className={refreshing ? "spin" : ""} /> Refresh
        </button>
      </div>

      <section className="summary-grid">
        <div className="card summary-card">
          <span className="summary-icon danger"><AlertIcon /></span>
          <div><small>Active incidents</small><strong>{summary.active}</strong></div>
        </div>
        <div className="card summary-card">
          <span className="summary-icon warning"><BellIcon /></span>
          <div><small>Critical</small><strong>{summary.critical}</strong></div>
        </div>
        <div className="card summary-card">
          <span className="summary-icon info"><ActivityIcon /></span>
          <div><small>Being handled</small><strong>{summary.acknowledged}</strong></div>
        </div>
        <div className="card summary-card">
          <span className="summary-icon success"><CheckIcon /></span>
          <div><small>Resolved today</small><strong>{summary.resolvedToday}</strong></div>
        </div>
      </section>

      <section className="responder-layout">
        <div className="card queue-card">
          <div className="card-header">
            <div>
              <span className="section-label"><BellIcon /> Alert queue</span>
              <h3>Incoming incidents</h3>
            </div>
            <span className="muted-badge">{filteredIncidents.length}</span>
          </div>

          <div className="filter-tabs" role="tablist" aria-label="Incident filter">
            {(["Active", "All", "Critical"] as Filter[]).map((item) => (
              <button
                key={item}
                type="button"
                role="tab"
                aria-selected={filter === item}
                className={filter === item ? "active" : ""}
                onClick={() => setFilter(item)}
              >
                {item}
              </button>
            ))}
          </div>

          <div className="incident-list">
            {filteredIncidents.length === 0 ? (
              <div className="empty-state compact-empty">
                <CheckIcon />
                <strong>Queue is clear</strong>
                <p>No incidents match this filter.</p>
              </div>
            ) : (
              filteredIncidents.map((incident) => (
                <button
                  key={incident.id}
                  type="button"
                  className={`incident-row ${selectedId === incident.id ? "selected" : ""}`}
                  onClick={() => setSelectedId(incident.id)}
                >
                  <span className={`severity-dot ${incident.severity}`} />
                  <span className="incident-row-main">
                    <strong>
                      {incident.emergencyType === "GEOFENCE"
                        ? incident.geofenceName ?? "Geo-fence alert"
                        : `${incident.emergencyType} · ${incident.touristName}`}
                    </strong>
                    <small>
                      {formatCoordinates(incident)} · {relativeTime(incident.updatedAt)}
                    </small>
                  </span>
                  <StatusPill label={incident.status} />
                  <ChevronIcon className="row-chevron" />
                </button>
              ))
            )}
          </div>
        </div>

        <div className="card detail-card">
          {selected ? (
            <>
              <div className="card-header detail-header">
                <div>
                  <span className="section-label"><ServerIcon /> Incident detail</span>
                  <h3>{selected.emergencyType} · {selected.touristName}</h3>
                </div>
                <StatusPill label={selected.status} />
              </div>

              <GeoMap
                geofences={geofences}
                position={{ latitude: selected.latitude, longitude: selected.longitude }}
                accuracyMeters={selected.accuracyMeters}
                incidents={incidents.filter(isActive)}
                selectedIncidentId={selected.id}
                compact
              />

              <div className="detail-grid">
                <div>
                  <small>Reported</small>
                  <strong>{clockTime(selected.createdAt)}</strong>
                </div>
                <div>
                  <small>Severity</small>
                  <strong className={`severity-text ${selected.severity}`}>
                    {selected.severity}
                  </strong>
                </div>
                <div>
                  <small>Assigned</small>
                  <strong>{selected.assignedTo ?? "Unassigned"}</strong>
                </div>
                <div>
                  <small>Alerts</small>
                  <strong>{selected.alerts.length}</strong>
                </div>
              </div>

              <div className="detail-location">
                <MapPinLine incident={selected} />
              </div>

              <div className="action-row">
                {nextAction && (
                  <button
                    type="button"
                    className="primary-button small"
                    onClick={() => void updateIncident({ status: nextAction.status })}
                    disabled={updating || selected.status === "Closed"}
                  >
                    <CheckIcon /> {nextAction.label}
                  </button>
                )}
                {!selected.assignedTo && isActive(selected) && (
                  <button
                    type="button"
                    className="secondary-button small"
                    onClick={() => void updateIncident({ assignedTo: user.name })}
                    disabled={updating}
                  >
                    <UserIcon /> Assign to me
                  </button>
                )}
              </div>

              <div className="note-composer">
                <input
                  value={note}
                  onChange={(event) => setNote(event.target.value)}
                  placeholder="Add a response note…"
                  maxLength={500}
                  aria-label="Response note"
                />
                <button
                  type="button"
                  className="icon-button"
                  onClick={() => void updateIncident({ notes: note })}
                  disabled={updating || !note.trim()}
                  aria-label="Add note"
                  title="Add note"
                >
                  <NoteIcon />
                </button>
              </div>

              {selected.notes.length > 0 && (
                <div className="notes-list">
                  <span className="mini-label">Response notes</span>
                  {selected.notes.map((item, index) => (
                    <p key={`${item}-${index}`}>{item}</p>
                  ))}
                </div>
              )}
            </>
          ) : (
            <div className="empty-state">
              <BellIcon />
              <strong>Select an incident</strong>
              <p>Choose an alert from the queue to see its details.</p>
            </div>
          )}
        </div>
      </section>

      <section className="card activity-card">
        <div className="card-header">
          <div>
            <span className="section-label"><ClockIcon /> Activity log</span>
            <h3>Recent system events</h3>
          </div>
          <span className="muted-badge">{events.length}</span>
        </div>
        {events.length === 0 ? (
          <p className="empty-copy">No activity recorded yet.</p>
        ) : (
          <div className="event-list">
            {events.slice(0, 8).map((event) => (
              <div className="event-row" key={event.id}>
                <i className={`event-dot event-${event.type.toLowerCase()}`} />
                <span>{event.message}</span>
                <small>{clockTime(event.createdAt)}</small>
              </div>
            ))}
          </div>
        )}
      </section>

      <ToastStack toasts={toasts} onDismiss={dismiss} />
    </>
  );
}

function MapPinLine({ incident }: { incident: Incident }) {
  return (
    <>
      <span className="section-label">Latest reported location</span>
      <strong>
        {formatCoordinates(incident)} · ±{Math.round(incident.accuracyMeters)} m
      </strong>
      {incident.geofenceName && <small>{incident.geofenceName}</small>}
    </>
  );
}
