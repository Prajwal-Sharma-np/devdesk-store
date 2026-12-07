import { NextRequest, NextResponse } from "next/server";
import { handleApiError, parseJsonBody } from "@/lib/api-response";
import {
  createSession,
  isSecureRequest,
  setSessionCookie,
} from "@/lib/auth";
import { loginUser } from "@/lib/store-service";

export async function POST(request: NextRequest) {
  try {
    const body = await parseJsonBody<{
      email?: unknown;
      password?: unknown;
    }>(request);

    const email = typeof body.email === "string" ? body.email : "";
    const password = typeof body.password === "string" ? body.password : "";

    const user = loginUser(email, password);
    const { token, expiresAt } = createSession(user.id);

    const response = NextResponse.json({ user });
    setSessionCookie(response, token, expiresAt, isSecureRequest(request));

    return response;
  } catch (error) {
    return handleApiError(error);
  }
}
