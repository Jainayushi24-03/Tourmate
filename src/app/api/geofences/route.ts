import { NextResponse } from "next/server";

import { getSession } from "@/lib/auth";
import { handleApiError, HttpError } from "@/lib/http";
import { readStoreSnapshot } from "@/lib/store";

export const runtime = "nodejs";

export async function GET() {
  try {
    const user = await getSession();
    if (!user) throw new HttpError(401, "Please sign in to continue.");

    const store = await readStoreSnapshot();
    return NextResponse.json({ geofences: store.geofences });
  } catch (error) {
    return handleApiError(error);
  }
}
