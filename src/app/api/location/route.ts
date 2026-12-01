import { NextResponse } from "next/server";

import { getSession } from "@/lib/auth";
import { evaluateZones, haversineDistanceMeters } from "@/lib/geo";
import { handleApiError, HttpError } from "@/lib/http";
import {
  createIncidentInStore,
  findActiveIncident,
  mergeIncidentInStore,
} from "@/lib/incidents";
import { enforceRateLimit } from "@/lib/rateLimit";
import { createId, makeEvent, mutateStore, readStoreSnapshot } from "@/lib/store";
import type { LocationUpdate } from "@/lib/types";
import { readJsonBody, validateLocation } from "@/lib/validation";

export const runtime = "nodejs";

export async function GET() {
  try {
    const user = await getSession();
    if (!user) throw new HttpError(401, "Please sign in to continue.");
    if (user.role !== "tourist") {
      throw new HttpError(403, "Only tourists can read location history.");
    }

    const store = await readStoreSnapshot();
    const latest = [...store.locations]
      .reverse()
      .find((item) => item.userId === user.id);

    const zones = latest
      ? evaluateZones(
          { latitude: latest.latitude, longitude: latest.longitude },
          store.geofences,
          latest.accuracyMeters,
        )
      : [];

    return NextResponse.json({ latest, zones });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: Request) {
  try {
    const user = await getSession();
    if (!user) throw new HttpError(401, "Please sign in to continue.");
    if (user.role !== "tourist") {
      throw new HttpError(403, "Only tourists can submit location updates.");
    }

    enforceRateLimit(`location:${user.id}`, 60, 60_000);

    const input = validateLocation(await readJsonBody(request));
    const position = {
      latitude: input.latitude,
      longitude: input.longitude,
    };

    return NextResponse.json(
      await mutateStore((store) => {
        const previous = [...store.locations]
          .reverse()
          .find((item) => item.userId === user.id);

        const update: LocationUpdate = {
          id: createId("loc"),
          userId: user.id,
          ...position,
          accuracyMeters: input.accuracyMeters,
          capturedAt: input.capturedAt,
          receivedAt: new Date().toISOString(),
          source: input.source,
        };
        store.locations.push(update);

        store.events.push(
          makeEvent("LOCATION_RECEIVED", `Location received for ${user.name}.`, {
            actorId: user.id,
            actorName: user.name,
          }),
        );

        const zones = evaluateZones(position, store.geofences, input.accuracyMeters);
        const autoCreated: string[] = [];

        for (const zone of zones) {
          const wasInside = previous
            ? haversineDistanceMeters(previous, zone.fence.center) <= zone.fence.radiusMeters
            : false;

          if (zone.inside && !wasInside) {
            store.events.push(
              makeEvent(
                "GEOFENCE_ENTRY",
                `${user.name} entered ${zone.fence.name}.`,
                { actorId: user.id, actorName: user.name },
              ),
            );
          } else if (!zone.inside && wasInside) {
            store.events.push(
              makeEvent(
                "GEOFENCE_EXIT",
                `${user.name} left ${zone.fence.name}.`,
                { actorId: user.id, actorName: user.name },
              ),
            );
          }

          if (!zone.shouldAlert || wasInside) continue;

          const incidentInput = {
            latitude: position.latitude,
            longitude: position.longitude,
            accuracyMeters: input.accuracyMeters,
            emergencyType: "GEOFENCE" as const,
            severity: zone.fence.severity,
            source: "geofence" as const,
            geofenceId: zone.fence.id,
            geofenceName: zone.fence.name,
            notes: `Automatic alert: ${zone.fence.description}`,
          };

          const active = findActiveIncident(store, user, incidentInput);
          if (!active) {
            const created = createIncidentInStore(store, user, incidentInput);
            autoCreated.push(created.id);
          } else {
            mergeIncidentInStore(store, active, incidentInput, user);
          }
        }

        return {
          latest: update,
          zones,
          autoCreated,
          activeIncidents: store.incidents.filter(
            (incident) =>
              incident.touristId === user.id &&
              ["New", "Acknowledged", "In Progress"].includes(incident.status),
          ).length,
          serverTime: new Date().toISOString(),
        };
      }),
    );
  } catch (error) {
    return handleApiError(error);
  }
}
