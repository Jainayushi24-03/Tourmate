import { NextResponse } from "next/server";

import { getSession } from "@/lib/auth";
import { handleApiError, HttpError } from "@/lib/http";
import { enforceRateLimit } from "@/lib/rateLimit";
import { makeEvent, mutateStore, readStoreSnapshot } from "@/lib/store";
import type { Incident } from "@/lib/types";
import { readJsonBody, validateIncidentPatch } from "@/lib/validation";

export const runtime = "nodejs";

type IncidentContext = RouteContext<"/api/incidents/[id]">;

export async function GET(_request: Request, context: IncidentContext) {
  try {
    const user = await getSession();
    if (!user) throw new HttpError(401, "Please sign in to continue.");

    const { id } = await context.params;
    const store = await readStoreSnapshot();
    const incident = store.incidents.find((item) => item.id === id);

    if (!incident) throw new HttpError(404, "Incident not found.");
    if (user.role === "tourist" && incident.touristId !== user.id) {
      throw new HttpError(403, "You cannot view this incident.");
    }

    return NextResponse.json({ incident });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(request: Request, context: IncidentContext) {
  try {
    const user = await getSession();
    if (!user) throw new HttpError(401, "Please sign in to continue.");
    if (user.role !== "responder") {
      throw new HttpError(403, "Only responders can update incident status.");
    }

    enforceRateLimit(`incident-update:${user.id}`, 60, 60_000);

    const { id } = await context.params;
    const patch = validateIncidentPatch(await readJsonBody(request));

    const incident = await mutateStore<Incident>((store) => {
      const found = store.incidents.find((item) => item.id === id);
      if (!found) throw new HttpError(404, "Incident not found.");
      if (found.status === "Closed") {
        throw new HttpError(409, "A closed incident cannot be updated.");
      }

      const now = new Date().toISOString();
      const changes: string[] = [];

      if (patch.status) {
        found.status = patch.status;
        changes.push(`status → ${patch.status}`);
      }
      if (patch.assignedTo) {
        found.assignedTo = patch.assignedTo;
        changes.push(`assigned → ${patch.assignedTo}`);
      }
      if (patch.notes) {
        found.notes.push(patch.notes);
        changes.push("note added");
      }

      found.updatedAt = now;

      if (patch.status && patch.status !== "New") {
        for (const alert of found.alerts) {
          if (alert.status !== "acknowledged") {
            alert.status = "acknowledged";
            alert.acknowledgedAt = now;
          }
        }
      }

      store.events.push(
        makeEvent("INCIDENT_UPDATED", `Incident ${id}: ${changes.join(", ")}.`, {
          actorId: user.id,
          actorName: user.name,
          incidentId: id,
        }),
      );

      return found;
    });

    return NextResponse.json({ incident });
  } catch (error) {
    return handleApiError(error);
  }
}
