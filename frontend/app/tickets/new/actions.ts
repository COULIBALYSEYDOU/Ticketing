"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { revalidateAppCache } from "../../../lib/revalidate-app";

export type CreateTicketFormState = {
  error: string | null;
};


function isUuid(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}

function apiBase(): string {
  return process.env.API_BASE_URL ?? process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:3001/api";
}

export async function createTicketAction(
  _prevState: CreateTicketFormState,
  formData: FormData
): Promise<CreateTicketFormState> {
  const title = String(formData.get("title") ?? "").trim();
  const description = String(formData.get("description") ?? "").trim();
  const priority = String(formData.get("priority") ?? "MEDIUM");
  const impact = String(formData.get("impact") ?? "MEDIUM");
  const urgency = String(formData.get("urgency") ?? "MEDIUM");
  const clientId = String(formData.get("clientId") ?? "").trim();
  const equipmentId = String(formData.get("equipmentId") ?? "").trim();
  const assignedEngineerId = String(formData.get("assignedEngineerId") ?? "").trim();
  const createdAtLocal = String(formData.get("createdAt") ?? "").trim();

  if (!title || !description || !clientId) {
    return { error: "Titre, description et client sont obligatoires." };
  }

  const token = (await cookies()).get("tf_access_token")?.value;
  if (!token) {
    return { error: "Connexion requise pour creer un ticket." };
  }

  const body: Record<string, unknown> = {
    title,
    description,
    priority,
    impact,
    urgency,
    clientId
  };

  if (equipmentId) {
    body.equipmentId = equipmentId;
  }
  if (assignedEngineerId) {
    if (!isUuid(assignedEngineerId)) {
      return { error: "Ingenieur assigne: laissez vide ou saisissez une UUID valide." };
    }
    body.assignedEngineerId = assignedEngineerId;
  }
  if (createdAtLocal) {
    const d = new Date(createdAtLocal);
    if (Number.isNaN(d.getTime())) {
      return { error: "Date de creation invalide." };
    }
    body.createdAt = d.toISOString();
  }

  let res: Response;
  try {
    res = await fetch(`${apiBase()}/tickets`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify(body),
      cache: "no-store"
    });
  } catch {
    return { error: "Impossible de joindre l API (verifiez que le backend est demarre)." };
  }

  if (!res.ok) {
    const text = await res.text();
    let message = text || "Erreur lors de la creation du ticket.";
    try {
      const parsed = JSON.parse(text) as { message?: string | string[] };
      if (Array.isArray(parsed.message)) {
        message = parsed.message.join(", ");
      } else if (typeof parsed.message === "string") {
        message = parsed.message;
      }
    } catch {
      /* garder message */
    }
    return { error: message };
  }

  let ticket: { id: string };
  try {
    ticket = (await res.json()) as { id: string };
  } catch {
    return { error: "Reponse API invalide." };
  }

  if (!ticket?.id) {
    return { error: "Reponse API inattendue (identifiant manquant)." };
  }

  await revalidateAppCache("/tickets");
  redirect(`/tickets/${ticket.id}`);
}
