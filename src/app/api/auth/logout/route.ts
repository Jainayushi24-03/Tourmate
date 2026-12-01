import { NextResponse } from "next/server";

import { clearSessionCookie, getSession } from "@/lib/auth";
import { handleApiError } from "@/lib/http";
import { makeEvent, mutateStore } from "@/lib/store";

export const runtime = "nodejs";

export async function POST() {
  try {
    const user = await getSession();

    if (user) {
      await mutateStore((store) => {
        store.events.push(
          makeEvent("LOGOUT", `${user.name} signed out.`, {
            actorId: user.id,
            actorName: user.name,
          }),
        );
      });
    }

    const response = NextResponse.json({ ok: true });
    clearSessionCookie(response);
    return response;
  } catch (error) {
    return handleApiError(error);
  }
}
