import { NextResponse } from "next/server";

import { getSession } from "@/lib/auth";
import { handleApiError, HttpError } from "@/lib/http";
import { makeEvent, mutateStore } from "@/lib/store";
import type { Incident } from "@/lib/types";

export const runtime = "nodejs";

type CancelContext = RouteContext<"/api/incidents/[id]/cancel">;

const CANCELLATION_WINDOW_MS = 120_000;

export async function POST(_request: Request, context: CancelContext) {
  try {
    const user = await getSession();
    if (!user) throw new HttpError(401, "Please sign in to continue.");
    if (user.role !== "tourist") {
      throw new HttpError(403, "Only the reporting tourist can cancel an alert.");
    }

    const { id } = await context.params;

    const incident = await mutateStore<Incident>((store) => {
      const found = store.incidents.find((item) => item.id === id);
      if (!found) throw new HttpError(404, "Incident not found.");
      if (found.touristId !== user.id) {
        throw new HttpError(403, "You cannot cancel this incident.");
      }
      if (found.status !== "New") {
        throw new HttpError(409, "This alert is already being handled.");
      }

      const age = Date.now() - new Date(found.createdAt).getTime();
      if (age > CANCELLATION_WINDOW_MS) {
        throw new HttpError(409, "The cancellation window has ended.");
      }

      const now = new Date().toISOString();
      found.status = "Closed";
      found.updatedAt = now;
      found.notes.push("Cancelled by tourist — false alarm.");
      for (const alert of found.alerts) {
        alert.status = "acknowledged";
        alert.acknowledgedAt = now;
      }

      store.events.push(
        makeEvent("INCIDENT_CANCELLED", `Tourist cancelled incident ${id}.`, {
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
