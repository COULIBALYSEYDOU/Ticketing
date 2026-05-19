import { NextRequest, NextResponse } from "next/server";
import { forwardToBackend, sessionBearerToken } from "../../../../lib/server-backend-api-base";

export async function GET() {
  const token = await sessionBearerToken();
  if (!token) {
    return NextResponse.json({ message: "Session requise." }, { status: 401 });
  }
  const upstream = await forwardToBackend("/catalog/clients", { method: "GET" });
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

export async function POST(request: NextRequest) {
  const token = await sessionBearerToken();
  if (!token) {
    return NextResponse.json({ message: "Session requise." }, { status: 401 });
  }
  const body = await request.text();
  const upstream = await forwardToBackend("/catalog/clients", { method: "POST", body });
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
