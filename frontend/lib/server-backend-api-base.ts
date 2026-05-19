import { cookies } from "next/headers";

/** Base URL NestJS pour les route handlers Next (proxy, server actions). */
export function backendApiBase(): string {
  return process.env.API_BASE_URL ?? process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:3001/api";
}

export async function sessionBearerToken(): Promise<string | undefined> {
  return (await cookies()).get("tf_access_token")?.value;
}

/** Propage une requête vers Nest avec le jeton de session (cookie httpOnly). `apiPath` inclut la query éventuelle. */
export async function forwardToBackend(
  apiPath: string,
  init: { method?: string; body?: string }
): Promise<Response> {
  const token = await sessionBearerToken();
  const path = apiPath.startsWith("/") ? apiPath : `/${apiPath}`;
  const url = `${backendApiBase()}${path}`;
  return fetch(url, {
    method: init.method ?? "GET",
    headers: {
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(init.body ? { "Content-Type": "application/json" } : {})
    },
    body: init.body,
    cache: "no-store"
  });
}
