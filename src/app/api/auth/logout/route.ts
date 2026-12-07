import { cookies } from "next/headers";
import { NextRequest, NextResponse } from "next/server";
import {
  clearSessionCookie,
  deleteSession,
  isSecureRequest,
  SESSION_COOKIE_NAME,
} from "@/lib/auth";

export async function POST(request: NextRequest) {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (token) {
    deleteSession(token);
  }

  const response = NextResponse.json({ ok: true });
  clearSessionCookie(response, isSecureRequest(request));
  return response;
}
