import type { GeoFence } from "@/lib/types";

export const DEMO_PASSWORD = "demo1234";

export const DEMO_ACCOUNTS = [
  {
    label: "Tourist",
    name: "Aarav Sharma",
    email: "tourist@tourmate.demo",
    id: "usr_tourist_001",
    role: "tourist" as const,
  },
  {
    label: "Responder",
    name: "Control Room",
    email: "responder@tourmate.demo",
    id: "usr_responder_001",
    role: "responder" as const,
  },
] as const;

export const GEOFENCES: GeoFence[] = [
  {
    id: "fence_safe_old_city",
    name: "Old City Tourist Zone",
    description: "Monitored tourist area with control-room coverage.",
    type: "safe",
    severity: "low",
    center: { latitude: 23.2599, longitude: 77.4126 },
    radiusMeters: 900,
    color: "#16a34a",
  },
  {
    id: "fence_safe_upper_lake",
    name: "Upper Lake Viewpoint",
    description: "Designated safe viewing area.",
    type: "safe",
    severity: "low",
    center: { latitude: 23.2545, longitude: 77.401 },
    radiusMeters: 520,
    color: "#16a34a",
  },
  {
    id: "fence_warning_station",
    name: "Station Transit Corridor",
    description: "Crowded transit area. Extra caution advised.",
    type: "warning",
    severity: "medium",
    center: { latitude: 23.266, longitude: 77.419 },
    radiusMeters: 430,
    color: "#fbbf24",
  },
  {
    id: "fence_danger_lake_edge",
    name: "Lake Edge — Restricted",
    description: "Unstable edge. Entry generates an automatic alert.",
    type: "danger",
    severity: "critical",
    center: { latitude: 23.2505, longitude: 77.3952 },
    radiusMeters: 340,
    color: "#dc2626",
  },
  {
    id: "fence_restricted_works",
    name: "Heritage Worksite",
    description: "Active construction. Entry generates an automatic alert.",
    type: "restricted",
    severity: "critical",
    center: { latitude: 23.2685, longitude: 77.4068 },
    radiusMeters: 280,
    color: "#b91c1c",
  },
];

export const SIMULATION_PRESETS = [
  {
    id: "safe",
    label: "Safe zone",
    detail: "Old City centre",
    latitude: 23.2599,
    longitude: 77.4126,
    accuracyMeters: 18,
  },
  {
    id: "boundary",
    label: "Near boundary",
    detail: "Low-confidence GPS",
    latitude: 23.2505,
    longitude: 77.3982,
    accuracyMeters: 180,
  },
  {
    id: "danger",
    label: "Restricted zone",
    detail: "Lake edge",
    latitude: 23.2505,
    longitude: 77.3952,
    accuracyMeters: 20,
  },
  {
    id: "outside",
    label: "Outside all zones",
    detail: "No active geo-fence",
    latitude: 23.285,
    longitude: 77.445,
    accuracyMeters: 25,
  },
] as const;

export const SESSION_COOKIE = "tourmate_session";
export const SESSION_MAX_AGE_SECONDS = 60 * 60 * 8;

export const ACTIVE_STATUSES = ["New", "Acknowledged", "In Progress"] as const;
