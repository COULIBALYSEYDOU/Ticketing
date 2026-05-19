"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import {
  assignMaintenanceEngineer,
  assignTicketEngineer,
  createUser,
  deleteUser,
  setUserActive
} from "../../../lib/api";
import type { CreateUserPayload, UserRole } from "../../../lib/ticket-types";

async function getAccessToken() {
  const token = (await cookies()).get("tf_access_token")?.value;
  if (!token) {
    throw new Error("Session expiree : nouvelle connexion requise.");
  }
  return token;
}

export async function adminCreateUserAction(formData: FormData) {
  const accessToken = await getAccessToken();
  const payload: CreateUserPayload = {
    fullName: String(formData.get("fullName") ?? "").trim(),
    email: String(formData.get("email") ?? "").trim(),
    password: String(formData.get("password") ?? ""),
    role: String(formData.get("role") ?? "CLIENT") as UserRole
  };
  if (!payload.fullName || !payload.email || payload.password.length < 6) {
    throw new Error("Nom, email et mot de passe (6 caracteres min.) sont obligatoires.");
  }
  await createUser(accessToken, payload);
  revalidatePath("/admin/users");
  revalidatePath("/dashboard");
}

export async function adminSetUserActiveAction(formData: FormData) {
  const accessToken = await getAccessToken();
  const userId = String(formData.get("userId") ?? "");
  const isActive = String(formData.get("isActive") ?? "") === "true";
  if (!userId) {
    throw new Error("Utilisateur manquant.");
  }
  await setUserActive(accessToken, userId, isActive);
  revalidatePath("/admin/users");
  revalidatePath("/dashboard");
}

export async function adminDeleteUserAction(formData: FormData) {
  const accessToken = await getAccessToken();
  const userId = String(formData.get("userId") ?? "");
  if (!userId) {
    throw new Error("Utilisateur manquant.");
  }
  await deleteUser(accessToken, userId);
  revalidatePath("/admin/users");
  revalidatePath("/dashboard");
}

export async function adminAssignTicketAction(formData: FormData) {
  const accessToken = await getAccessToken();
  const ticketId = String(formData.get("ticketId") ?? "");
  const engineerId = String(formData.get("engineerId") ?? "").trim();
  if (!ticketId) {
    throw new Error("Ticket requis.");
  }
  await assignTicketEngineer(accessToken, ticketId, engineerId || undefined);
  revalidatePath("/admin/users");
  revalidatePath("/tickets");
  revalidatePath("/dashboard");
}

export async function adminAssignMaintenanceAction(formData: FormData) {
  const accessToken = await getAccessToken();
  const maintenanceId = String(formData.get("maintenanceId") ?? "");
  const assignedUserId = String(formData.get("assignedUserId") ?? "").trim();
  if (!maintenanceId) {
    throw new Error("Maintenance requise.");
  }
  await assignMaintenanceEngineer(accessToken, maintenanceId, assignedUserId || undefined);
  revalidatePath("/admin/users");
  revalidatePath("/maintenance");
  revalidatePath("/dashboard");
}
