import { NextRequest, NextResponse } from "next/server";
import { forwardToBackend, sessionBearerToken } from "../../../../../lib/server-backend-api-base";

export async function PATCH(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const token = await sessionBearerToken();
  if (!token) {
    return NextResponse.json({ message: "Session requise." }, { status: 401 });
  }
  const body = await request.text();
  const upstream = await forwardToBackend(`/contracts/${id}/renew`, { method: "PATCH", body });
  const text = await upstream.text();
  if (!upstream.ok) {
    return new NextResponse(text || upstream.statusText, {
      status: upstream.status,
      headers: { "Content-Type": upstream.headers.get("content-type") ?? "application/json" }
    });
  }
  return new NextResponse(text, {
    status: upstream.status,
    headers: { "Content-Type": upstream.headers.get("content-type") ?? "application/json" }
  });
}
