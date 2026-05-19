import { NextRequest, NextResponse } from "next/server";
import { forwardToBackend, sessionBearerToken } from "../../../../lib/server-backend-api-base";

export async function GET(request: NextRequest) {
  const token = await sessionBearerToken();
  if (!token) {
    return NextResponse.json({ message: "Session requise." }, { status: 401 });
  }
  const clientId = request.nextUrl.searchParams.get("clientId");
  const path = clientId
    ? `/catalog/equipments?clientId=${encodeURIComponent(clientId)}`
    : "/catalog/equipments";
  const upstream = await forwardToBackend(path, { method: "GET" });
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
