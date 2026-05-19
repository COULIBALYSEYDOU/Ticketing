import { cookies } from "next/headers";
import { NextRequest, NextResponse } from "next/server";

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

export async function POST(request: NextRequest) {
  const body = await request.json().catch(() => null);
  const accessToken = typeof body?.accessToken === "string" ? body.accessToken : "";
  const refreshToken = typeof body?.refreshToken === "string" ? body.refreshToken : "";

  if (!accessToken || !refreshToken) {
    return NextResponse.json({ message: "Jetons d'acces et de rafraichissement requis" }, { status: 400 });
  }

  const base = cookieBase();
  const cookieStore = await cookies();
  cookieStore.set(COOKIE_ACCESS, accessToken, {
    ...base,
    maxAge: EIGHT_HOURS_SECONDS
  });
  cookieStore.set(COOKIE_REFRESH, refreshToken, {
    ...base,
    maxAge: THIRTY_DAYS_SECONDS
  });

  return NextResponse.json({ success: true });
}

export async function DELETE() {
  const cookieStore = await cookies();
  const access = cookieStore.get(COOKIE_ACCESS)?.value;
  if (access) {
    try {
      await fetch(`${backendApiBase()}/auth/logout`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${access}`,
          "Content-Type": "application/json"
        },
        cache: "no-store"
      });
    } catch {
      /* ignore reseau : on efface quand meme les cookies */
    }
  }

  const cleared = { ...cookieBase(), maxAge: 0 };
  cookieStore.set(COOKIE_ACCESS, "", cleared);
  cookieStore.set(COOKIE_REFRESH, "", cleared);

  return NextResponse.json({ success: true });
}
