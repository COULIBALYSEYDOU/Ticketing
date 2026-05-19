import { cookies } from "next/headers";
import { NextResponse } from "next/server";

import { backendApiBase } from "../../../../lib/server-backend-api-base";

const COOKIE_ACCESS = "tf_access_token";
const COOKIE_REFRESH = "tf_refresh_token";
const EIGHT_HOURS_SECONDS = 60 * 60 * 8;
const THIRTY_DAYS_SECONDS = 60 * 60 * 24 * 30;

function cookieBase() {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
    path: "/"
  };
}

export async function POST() {
  const cookieStore = await cookies();
  const refreshToken = cookieStore.get(COOKIE_REFRESH)?.value;
  if (!refreshToken) {
    return NextResponse.json({ message: "Session expiree" }, { status: 401 });
  }

  const res = await fetch(`${backendApiBase()}/auth/refresh`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ refreshToken }),
    cache: "no-store"
  });

  if (!res.ok) {
    const cleared = { ...cookieBase(), maxAge: 0 };
    cookieStore.set(COOKIE_ACCESS, "", cleared);
    cookieStore.set(COOKIE_REFRESH, "", cleared);
    return NextResponse.json({ message: "Refresh invalide" }, { status: 401 });
  }

  const data = (await res.json()) as { accessToken?: string; refreshToken?: string };
  if (!data.accessToken || !data.refreshToken) {
    return NextResponse.json({ message: "Reponse refresh invalide" }, { status: 502 });
  }

  const base = cookieBase();
  cookieStore.set(COOKIE_ACCESS, data.accessToken, {
    ...base,
    maxAge: EIGHT_HOURS_SECONDS
  });
  cookieStore.set(COOKIE_REFRESH, data.refreshToken, {
    ...base,
    maxAge: THIRTY_DAYS_SECONDS
  });

  return NextResponse.json({ success: true });
}
