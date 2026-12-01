import { NextResponse } from "next/server";

export class HttpError extends Error {
  constructor(
    public readonly status: number,
    message: string,
    public readonly details?: unknown,
  ) {
    super(message);
    this.name = "HttpError";
  }
}

export function jsonError(
  status: number,
  message: string,
  details?: unknown,
): NextResponse {
  return NextResponse.json(
    {
      error: message,
      ...(details ? { details } : {}),
    },
    { status },
  );
}

export function handleApiError(error: unknown): NextResponse {
  if (error instanceof HttpError) {
    return jsonError(error.status, error.message, error.details);
  }

  console.error("TourMate API error:", error);
  return jsonError(500, "The server could not complete the request.");
}
