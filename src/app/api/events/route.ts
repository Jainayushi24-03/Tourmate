import { NextResponse } from "next/server";

import { getSession } from "@/lib/auth";
import { handleApiError, HttpError } from "@/lib/http";
import { readStoreSnapshot } from "@/lib/store";

export const runtime = "nodejs";

export async function GET(request: Request) {
  try {
    const user = await getSession();
    if (!user) throw new HttpError(401, "Please sign in to continue.");
    if (user.role !== "responder") {
      throw new HttpError(403, "Only responders can view the activity log.");
    }

    const url = new URL(request.url);
    const requestedLimit = Number(url.searchParams.get("limit") ?? "30");
    const limit = Number.isFinite(requestedLimit)
      ? Math.min(Math.max(Math.trunc(requestedLimit), 1), 100)
      : 30;

    const store = await readStoreSnapshot();
    const events = [...store.events].reverse().slice(0, limit);

    return NextResponse.json({ events, total: store.events.length });
  } catch (error) {
    return handleApiError(error);
  }
}
