import { NextResponse } from "next/server";

import { attachSessionCookie, createSessionToken } from "@/lib/auth";
import { clientIp, enforceRateLimit } from "@/lib/rateLimit";
import { handleApiError, HttpError } from "@/lib/http";
import { makeEvent, mutateStore, verifyPassword } from "@/lib/store";
import type { SessionUser } from "@/lib/types";
import { readJsonBody, validateLogin } from "@/lib/validation";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    enforceRateLimit(`login:${clientIp(request)}`, 8, 60_000);

    const body = await readJsonBody(request);
    const { email, password } = validateLogin(body);

    const user = await mutateStore<SessionUser | null>((store) => {
      const found = store.users.find(
        (candidate) => candidate.email.toLowerCase() === email,
      );
      if (!found || !verifyPassword(password, found.passwordSalt, found.passwordHash)) {
        return null;
      }

      store.events.push(
        makeEvent("LOGIN", `${found.name} signed in.`, {
          actorId: found.id,
          actorName: found.name,
        }),
      );

      return {
        id: found.id,
        name: found.name,
        email: found.email,
        role: found.role,
      };
    });

    if (!user) {
      throw new HttpError(401, "Invalid email or password.");
    }

    const response = NextResponse.json({ user });
    attachSessionCookie(response, createSessionToken(user));
    return response;
  } catch (error) {
    return handleApiError(error);
  }
}
