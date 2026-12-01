import { createId, makeEvent } from "@/lib/store";
import { ACTIVE_STATUSES } from "@/lib/constants";
import type {
  AlertRecord,
  AppStore,
  EmergencyType,
  Incident,
  SessionUser,
  Severity,
} from "@/lib/types";

export interface NewIncidentInput {
  latitude: number;
  longitude: number;
  accuracyMeters: number;
  emergencyType: EmergencyType;
  severity: Severity;
  source: "manual" | "geofence";
  geofenceId?: string;
  geofenceName?: string;
  notes?: string;
}

export function isActiveIncident(incident: Incident): boolean {
  return (ACTIVE_STATUSES as readonly string[]).includes(incident.status);
}

function makeAlert(incidentId: string, message: string): AlertRecord {
  return {
    id: createId("alert"),
    incidentId,
    channel: "dashboard",
    recipientRole: "responder",
    status: "delivered",
    message,
    createdAt: new Date().toISOString(),
  };
}

export function createIncidentInStore(
  store: AppStore,
  user: SessionUser,
  input: NewIncidentInput,
): Incident {
  const now = new Date().toISOString();
  const incident: Incident = {
    id: createId("inc"),
    touristId: user.id,
    touristName: user.name,
    emergencyType: input.emergencyType,
    source: input.source,
    geofenceId: input.geofenceId,
    geofenceName: input.geofenceName,
    severity: input.severity,
    status: "New",
    latitude: input.latitude,
    longitude: input.longitude,
    accuracyMeters: input.accuracyMeters,
    createdAt: now,
    updatedAt: now,
    assignedTo: null,
    notes: input.notes ? [input.notes] : [],
    alerts: [],
    duplicateCount: 0,
  };

  incident.alerts.push(
    makeAlert(
      incident.id,
      `${input.emergencyType} from ${user.name}. Responder dashboard notified.`,
    ),
  );

  store.incidents.unshift(incident);
  store.events.push(
    makeEvent("INCIDENT_CREATED", `${input.emergencyType} incident created for ${user.name}.`, {
      actorId: user.id,
      actorName: user.name,
      incidentId: incident.id,
    }),
  );

  return incident;
}

export function mergeIncidentInStore(
  store: AppStore,
  incident: Incident,
  input: NewIncidentInput,
  actor: SessionUser,
): Incident {
  const now = new Date().toISOString();
  incident.latitude = input.latitude;
  incident.longitude = input.longitude;
  incident.accuracyMeters = input.accuracyMeters;
  incident.updatedAt = now;
  incident.duplicateCount += 1;

  if (input.notes) incident.notes.push(input.notes);

  incident.alerts.push(
    makeAlert(incident.id, `Updated location received for active ${incident.emergencyType}.`),
  );

  store.events.push(
    makeEvent("INCIDENT_MERGED", `Repeated request merged into active incident ${incident.id}.`, {
      actorId: actor.id,
      actorName: actor.name,
      incidentId: incident.id,
    }),
  );

  return incident;
}

export function findActiveIncident(
  store: AppStore,
  user: SessionUser,
  input: NewIncidentInput,
): Incident | undefined {
  return store.incidents.find((incident) => {
    if (incident.touristId !== user.id || !isActiveIncident(incident)) return false;

    if (input.source === "geofence") {
      return incident.geofenceId === input.geofenceId;
    }
    return incident.emergencyType === input.emergencyType;
  });
}
