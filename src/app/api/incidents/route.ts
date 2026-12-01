import { NextResponse } from "next/server";

import { getSession } from "@/lib/auth";
import { handleApiError, HttpError } from "@/lib/http";
import {
  createIncidentInStore,
  findActiveIncident,
  mergeIncidentInStore,
} from "@/lib/incidents";
import { enforceRateLimit } from "@/lib/rateLimit";
import { mutateStore, readStoreSnapshot } from "@/lib/store";
import type { IncidentStatus } from "@/lib/types";
import { readJsonBody, validateIncident } from "@/lib/validation";

export const runtime = "nodejs";

const VALID_STATUSES: IncidentStatus[] = [
  "New",
  "Acknowledged",
  "In Progress",
  "Resolved",
  "Closed",
];

export async function GET(request: Request) {
  try {
    const user = await getSession();
    if (!user) throw new HttpError(401, "Please sign in to continue.");

    const url = new URL(request.url);
    const status = url.searchParams.get("status");
    const requestedLimit = Number(url.searchParams.get("limit") ?? "50");
    const limit = Number.isFinite(requestedLimit)
      ? Math.min(Math.max(Math.trunc(requestedLimit), 1), 100)
      : 50;

    const store = await readStoreSnapshot();
    let incidents =
      user.role === "responder"
        ? store.incidents
        : store.incidents.filter((incident) => incident.touristId === user.id);

    if (status && VALID_STATUSES.includes(status as IncidentStatus)) {
      incidents = incidents.filter((incident) => incident.status === status);
    }

    return NextResponse.json({
      incidents: incidents.slice(0, limit),
      total: incidents.length,
    });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: Request) {
  try {
    const user = await getSession();
    if (!user) throw new HttpError(401, "Please sign in to continue.");
    if (user.role !== "tourist") {
      throw new HttpError(403, "Only tourists can create emergency incidents.");
    }

    enforceRateLimit(`incident:${user.id}`, 10, 60_000);

    const input = validateIncident(await readJsonBody(request));

    const incident = await mutateStore((store) => {
      const active = findActiveIncident(store, user, input);
      return active
        ? mergeIncidentInStore(store, active, input, user)
        : createIncidentInStore(store, user, input);
    });

    return NextResponse.json({ incident }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
