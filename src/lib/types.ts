export type Role = "tourist" | "responder";

export type Severity = "low" | "medium" | "critical";

export type IncidentStatus =
  | "New"
  | "Acknowledged"
  | "In Progress"
  | "Resolved"
  | "Closed";

export type EmergencyType = "SOS" | "GEOFENCE" | "OTHER";

export type ZoneType = "safe" | "warning" | "danger" | "restricted";

export interface SessionUser {
  id: string;
  name: string;
  email: string;
  role: Role;
}

export interface StoredUser extends SessionUser {
  passwordSalt: string;
  passwordHash: string;
  createdAt: string;
}

export interface Coordinates {
  latitude: number;
  longitude: number;
}

export interface GeoFence {
  id: string;
  name: string;
  description: string;
  type: ZoneType;
  severity: Severity;
  center: Coordinates;
  radiusMeters: number;
  color: string;
}

export interface LocationUpdate extends Coordinates {
  id: string;
  userId: string;
  accuracyMeters: number;
  capturedAt: string;
  receivedAt: string;
  source: "gps" | "simulated";
}

export interface AlertRecord {
  id: string;
  incidentId: string;
  channel: "dashboard" | "push" | "sms";
  recipientRole: Role;
  status: "pending" | "delivered" | "acknowledged";
  message: string;
  createdAt: string;
  acknowledgedAt?: string;
}

export interface Incident {
  id: string;
  touristId: string;
  touristName: string;
  emergencyType: EmergencyType;
  source: "manual" | "geofence";
  geofenceId?: string;
  geofenceName?: string;
  severity: Severity;
  status: IncidentStatus;
  latitude: number;
  longitude: number;
  accuracyMeters: number;
  createdAt: string;
  updatedAt: string;
  assignedTo?: string | null;
  notes: string[];
  alerts: AlertRecord[];
  duplicateCount: number;
}

export interface AuditEvent {
  id: string;
  type:
    | "LOGIN"
    | "LOGOUT"
    | "LOCATION_RECEIVED"
    | "INCIDENT_CREATED"
    | "INCIDENT_MERGED"
    | "INCIDENT_UPDATED"
    | "INCIDENT_CANCELLED"
    | "GEOFENCE_ENTRY"
    | "GEOFENCE_EXIT"
    | "RATE_LIMITED";
  actorId?: string;
  actorName?: string;
  incidentId?: string;
  message: string;
  createdAt: string;
}

export interface AppStore {
  users: StoredUser[];
  geofences: GeoFence[];
  locations: LocationUpdate[];
  incidents: Incident[];
  events: AuditEvent[];
}

export interface ZoneStatus {
  fence: GeoFence;
  distanceMeters: number;
  inside: boolean;
  nearBoundary: boolean;
  confidence: "high" | "medium" | "low";
  shouldAlert: boolean;
}
