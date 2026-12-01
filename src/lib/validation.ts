import { HttpError } from "@/lib/http";
import type { EmergencyType, IncidentStatus, Severity } from "@/lib/types";

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export async function readJsonBody(request: Request): Promise<Record<string, unknown>> {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    throw new HttpError(400, "Request body must be valid JSON.");
  }

  if (!isRecord(body)) {
    throw new HttpError(400, "Request body must be a JSON object.");
  }
  return body;
}

function readString(
  body: Record<string, unknown>,
  key: string,
  options: { required?: boolean; maxLength?: number; minLength?: number } = {},
): string | undefined {
  const value = body[key];
  if (value === undefined || value === null || value === "") {
    if (options.required) throw new HttpError(400, `${key} is required.`);
    return undefined;
  }
  if (typeof value !== "string") {
    throw new HttpError(400, `${key} must be a string.`);
  }
  const trimmed = value.trim();
  if (options.minLength && trimmed.length < options.minLength) {
    throw new HttpError(400, `${key} is too short.`);
  }
  if (options.maxLength && trimmed.length > options.maxLength) {
    throw new HttpError(400, `${key} is too long.`);
  }
  return trimmed;
}

function readFiniteNumber(body: Record<string, unknown>, key: string): number {
  const value = body[key];
  if (typeof value !== "number" || !Number.isFinite(value)) {
    throw new HttpError(400, `${key} must be a valid number.`);
  }
  return value;
}

function validateCoordinates(latitude: number, longitude: number): void {
  if (latitude < -90 || latitude > 90) {
    throw new HttpError(400, "latitude must be between -90 and 90.");
  }
  if (longitude < -180 || longitude > 180) {
    throw new HttpError(400, "longitude must be between -180 and 180.");
  }
}

export function validateLogin(body: Record<string, unknown>) {
  const email = readString(body, "email", { required: true, maxLength: 160 })!.toLowerCase();
  const password = readString(body, "password", { required: true, maxLength: 200 })!;

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new HttpError(400, "Enter a valid email address.");
  }

  return { email, password };
}

export function validateLocation(body: Record<string, unknown>) {
  const latitude = readFiniteNumber(body, "latitude");
  const longitude = readFiniteNumber(body, "longitude");
  validateCoordinates(latitude, longitude);

  const accuracyRaw = body.accuracyMeters;
  const accuracyMeters =
    accuracyRaw === undefined ? 50 : readFiniteNumber(body, "accuracyMeters");
  if (accuracyMeters < 0 || accuracyMeters > 100_000) {
    throw new HttpError(400, "accuracyMeters must be a reasonable positive value.");
  }

  const source: "gps" | "simulated" =
    body.source === "simulated" ? "simulated" : "gps";
  const capturedAt = readString(body, "capturedAt", { maxLength: 40 });
  if (capturedAt && Number.isNaN(Date.parse(capturedAt))) {
    throw new HttpError(400, "capturedAt must be an ISO timestamp.");
  }

  return {
    latitude,
    longitude,
    accuracyMeters,
    source,
    capturedAt: capturedAt ?? new Date().toISOString(),
  };
}

const EMERGENCY_TYPES: EmergencyType[] = ["SOS", "GEOFENCE", "OTHER"];
const SEVERITIES: Severity[] = ["low", "medium", "critical"];
const STATUSES: IncidentStatus[] = [
  "New",
  "Acknowledged",
  "In Progress",
  "Resolved",
  "Closed",
];

export function validateIncident(body: Record<string, unknown>) {
  const latitude = readFiniteNumber(body, "latitude");
  const longitude = readFiniteNumber(body, "longitude");
  validateCoordinates(latitude, longitude);

  const emergencyTypeRaw = body.emergencyType ?? "SOS";
  if (!EMERGENCY_TYPES.includes(emergencyTypeRaw as EmergencyType)) {
    throw new HttpError(400, "emergencyType is not supported.");
  }

  const severityRaw = body.severity ?? "critical";
  if (!SEVERITIES.includes(severityRaw as Severity)) {
    throw new HttpError(400, "severity is not supported.");
  }

  const source: "manual" | "geofence" =
    body.source === "geofence" ? "geofence" : "manual";
  const geofenceId = readString(body, "geofenceId", { maxLength: 120 });
  const geofenceName = readString(body, "geofenceName", { maxLength: 160 });
  const notes = readString(body, "notes", { maxLength: 500 });

  const accuracyRaw = body.accuracyMeters;
  const accuracyMeters =
    accuracyRaw === undefined ? 50 : readFiniteNumber(body, "accuracyMeters");

  return {
    latitude,
    longitude,
    accuracyMeters: Math.min(Math.max(accuracyMeters, 0), 100_000),
    emergencyType: emergencyTypeRaw as EmergencyType,
    severity: severityRaw as Severity,
    source,
    geofenceId,
    geofenceName,
    notes,
  };
}

export function validateIncidentPatch(body: Record<string, unknown>) {
  const statusRaw = body.status;
  if (statusRaw !== undefined && !STATUSES.includes(statusRaw as IncidentStatus)) {
    throw new HttpError(400, "status is not supported.");
  }

  const notes = readString(body, "notes", { maxLength: 500 });
  const assignedTo = readString(body, "assignedTo", { maxLength: 120 });

  if (statusRaw === undefined && notes === undefined && assignedTo === undefined) {
    throw new HttpError(400, "Provide at least one field to update.");
  }

  return {
    status: statusRaw as IncidentStatus | undefined,
    notes,
    assignedTo,
  };
}
