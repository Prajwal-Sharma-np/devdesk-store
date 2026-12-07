import { NextRequest, NextResponse } from "next/server";
import { handleApiError, parseJsonBody } from "@/lib/api-response";
import {
  createSession,
  isSecureRequest,
  setSessionCookie,
} from "@/lib/auth";
import { registerUser } from "@/lib/store-service";

export async function POST(request: NextRequest) {
  try {
    const body = await parseJsonBody<{
      name?: unknown;
      email?: unknown;
      password?: unknown;
    }>(request);

    const name = typeof body.name === "string" ? body.name : "";
    const email = typeof body.email === "string" ? body.email : "";
    const password = typeof body.password === "string" ? body.password : "";

    const user = registerUser(name, email, password);
    const { token, expiresAt } = createSession(user.id);

    const response = NextResponse.json({ user }, { status: 201 });
    setSessionCookie(response, token, expiresAt, isSecureRequest(request));

    return response;
  } catch (error) {
    return handleApiError(error);
  }
}
