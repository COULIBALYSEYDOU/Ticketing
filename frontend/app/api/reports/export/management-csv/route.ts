import { cookies } from "next/headers";
import { NextRequest, NextResponse } from "next/server";
import { backendApiBase } from "../../../../../lib/server-backend-api-base";

export async function GET(request: NextRequest) {
  const token = (await cookies()).get("tf_access_token")?.value;
  if (!token) {
    return NextResponse.json({ message: "Session requise pour telecharger cet export." }, { status: 401 });
  }
  const qs = request.nextUrl.searchParams.toString();
  const url = `${backendApiBase()}/reports/export/management.csv${qs ? `?${qs}` : ""}`;
  const upstream = await fetch(url, {
    headers: { Authorization: `Bearer ${token}` },
    cache: "no-store"
  });
  if (!upstream.ok) {
    const errText = await upstream.text();
    return new NextResponse(errText || upstream.statusText, {
      status: upstream.status,
      headers: { "Content-Type": "text/plain; charset=utf-8" }
    });
  }
  const buf = await upstream.arrayBuffer();
  const contentType = upstream.headers.get("content-type") ?? "text/csv; charset=utf-8";
  const disposition =
    upstream.headers.get("content-disposition") ?? 'attachment; filename="rapport-management.csv"';
  return new NextResponse(buf, {
    headers: {
      "Content-Type": contentType,
      "Content-Disposition": disposition
    }
  });
}
