import {
  ClientOption,
  AdminUser,
  AuditEvent,
  AuthUser,
  ContractsReport,
  Contract,
  CreateClientPayload,
  EngineerOption,
  CreateUserPayload,
  CreateContractPayload,
  CreateMaintenancePayload,
  CreateTicketPayload,
  EquipmentOption,
  Maintenance,
  MaintenanceReport,
  MaintenanceStatus,
  KpiTargetsPayload,
  LoginResponse,
  NotificationEvent,
  RoleDashboards,
  SlaActionQueueReport,
  SlaRiskReport,
  SlaByClientReport,
  SlaKpiReport,
  UpdateMaintenanceStatusPayload,
  RenewContractPayload,
  Ticket,
  TicketsReport,
  TicketStatus
} from "./ticket-types";

const API_BASE_URL = process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:3001/api";

type ApiRequestOptions = RequestInit & {
  accessToken?: string;
};

async function parseError(response: Response): Promise<Error> {
  const errorText = await response.text();
  try {
    const parsed = JSON.parse(errorText) as { message?: string | string[] };
    if (Array.isArray(parsed.message)) {
      return new Error(parsed.message.join(", "));
    }
    if (parsed.message) {
      return new Error(parsed.message);
    }
    return new Error(errorText || "Erreur API");
  } catch {
    return new Error(errorText || "Erreur API");
  }
}

async function apiRequest<T>(path: string, init?: ApiRequestOptions): Promise<T> {
  const accessToken = init?.accessToken;
  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
      ...(init?.headers ?? {})
    },
    cache: "no-store"
  });

  if (!response.ok) {
    return Promise.reject(await parseError(response));
  }

  return (await response.json()) as T;
}

export async function getTickets(status?: TicketStatus): Promise<Ticket[]> {
  const query = status ? `?status=${status}` : "";
  return apiRequest<Ticket[]>(`/tickets${query}`, { method: "GET" });
}

export async function getTicketsWithToken(accessToken: string, status?: TicketStatus): Promise<Ticket[]> {
  const query = status ? `?status=${status}` : "";
  return apiRequest<Ticket[]>(`/tickets${query}`, { method: "GET", accessToken });
}

export async function getTicketById(id: string): Promise<Ticket> {
  return apiRequest<Ticket>(`/tickets/${id}`, { method: "GET" });
}

export async function getTicketByIdWithToken(accessToken: string, id: string): Promise<Ticket> {
  return apiRequest<Ticket>(`/tickets/${id}`, { method: "GET", accessToken });
}

export async function createTicket(payload: CreateTicketPayload, accessToken: string): Promise<Ticket> {
  const body: Record<string, unknown> = {
    title: payload.title,
    description: payload.description,
    priority: payload.priority,
    clientId: payload.clientId
  };
  if (payload.equipmentId) {
    body.equipmentId = payload.equipmentId;
  }
  if (payload.assignedEngineerId) {
    body.assignedEngineerId = payload.assignedEngineerId;
  }
  if (payload.createdAt) {
    body.createdAt = payload.createdAt;
  }
  return apiRequest<Ticket>("/tickets", {
    method: "POST",
    body: JSON.stringify(body),
    accessToken
  });
}

export async function updateTicketStatus(id: string, status: TicketStatus): Promise<Ticket> {
  return apiRequest<Ticket>(`/tickets/${id}/status`, {
    method: "PATCH",
    body: JSON.stringify({ status })
  });
}

export async function getClientsWithToken(accessToken: string): Promise<ClientOption[]> {
  return apiRequest<ClientOption[]>("/catalog/clients", { method: "GET", accessToken });
}

export async function createClientWithToken(accessToken: string, payload: CreateClientPayload): Promise<ClientOption> {
  return apiRequest<ClientOption>("/catalog/clients", {
    method: "POST",
    accessToken,
    body: JSON.stringify({
      name: payload.name,
      email: payload.email.trim(),
      phone: payload.phone || undefined
    })
  });
}

export async function getEquipmentsWithToken(accessToken: string, clientId?: string): Promise<EquipmentOption[]> {
  const query = clientId ? `?clientId=${clientId}` : "";
  return apiRequest<EquipmentOption[]>(`/catalog/equipments${query}`, { method: "GET", accessToken });
}

export async function getCatalogEngineersWithToken(accessToken: string): Promise<EngineerOption[]> {
  return apiRequest<EngineerOption[]>("/catalog/engineers", { method: "GET", accessToken });
}

async function browserSessionJson<T>(path: string, init?: RequestInit): Promise<T> {
  const makeRequest = () => {
    const headers = new Headers(init?.headers);
    if (init?.body && !headers.has("Content-Type")) {
      headers.set("Content-Type", "application/json");
    }
    return fetch(path, {
      credentials: "same-origin",
      cache: "no-store",
      ...init,
      headers
    });
  };

  let response = await makeRequest();

  if (response.status === 401) {
    const refresh = await fetch("/api/auth/refresh", {
      method: "POST",
      credentials: "same-origin",
      cache: "no-store"
    });
    if (refresh.ok) {
      response = await makeRequest();
    }
  }

  if (!response.ok) {
    return Promise.reject(await parseError(response));
  }
  return (await response.json()) as T;
}

/** Catalogue clients via la session (route Next `/api/catalog/clients`), pour les composants client navigateur. */
export async function getCatalogClientsBrowser(): Promise<ClientOption[]> {
  return browserSessionJson<ClientOption[]>("/api/catalog/clients");
}

export async function postCatalogClientBrowser(payload: CreateClientPayload): Promise<ClientOption> {
  return browserSessionJson<ClientOption>("/api/catalog/clients", {
    method: "POST",
    body: JSON.stringify({
      name: payload.name,
      email: payload.email.trim(),
      phone: payload.phone || undefined
    })
  });
}

export async function getCatalogEquipmentsBrowser(clientId?: string): Promise<EquipmentOption[]> {
  const query = clientId ? `?clientId=${encodeURIComponent(clientId)}` : "";
  return browserSessionJson<EquipmentOption[]>(`/api/catalog/equipments${query}`);
}

export async function postContractBrowser(payload: CreateContractPayload): Promise<Contract> {
  return browserSessionJson<Contract>("/api/contracts", {
    method: "POST",
    body: JSON.stringify(payload)
  });
}

export async function patchContractRenewBrowser(id: string, payload: RenewContractPayload): Promise<Contract> {
  return browserSessionJson<Contract>(`/api/contracts/${encodeURIComponent(id)}/renew`, {
    method: "PATCH",
    body: JSON.stringify(payload)
  });
}

export async function postMaintenanceBrowser(payload: CreateMaintenancePayload): Promise<Maintenance> {
  return browserSessionJson<Maintenance>("/api/maintenance", {
    method: "POST",
    body: JSON.stringify(payload)
  });
}

export async function getContracts(): Promise<Contract[]> {
  return apiRequest<Contract[]>("/contracts", { method: "GET" });
}

export async function getContractsWithToken(accessToken: string): Promise<Contract[]> {
  return apiRequest<Contract[]>("/contracts", { method: "GET", accessToken });
}

export async function createContractWithToken(accessToken: string, payload: CreateContractPayload): Promise<Contract> {
  return apiRequest<Contract>("/contracts", {
    method: "POST",
    accessToken,
    body: JSON.stringify(payload)
  });
}

export async function renewContractWithToken(
  accessToken: string,
  id: string,
  payload: RenewContractPayload
): Promise<Contract> {
  return apiRequest<Contract>(`/contracts/${id}/renew`, {
    method: "PATCH",
    accessToken,
    body: JSON.stringify(payload)
  });
}

export async function getTicketsReport(): Promise<TicketsReport> {
  return apiRequest<TicketsReport>("/reports/tickets", { method: "GET" });
}

export async function getTicketsReportWithToken(accessToken: string): Promise<TicketsReport> {
  return apiRequest<TicketsReport>("/reports/tickets", { method: "GET", accessToken });
}

export async function getContractsReport(): Promise<ContractsReport> {
  return apiRequest<ContractsReport>("/reports/contracts", { method: "GET" });
}

export async function getContractsReportWithToken(accessToken: string): Promise<ContractsReport> {
  return apiRequest<ContractsReport>("/reports/contracts", { method: "GET", accessToken });
}

export async function getMaintenance(status?: MaintenanceStatus): Promise<Maintenance[]> {
  const query = status ? `?status=${status}` : "";
  return apiRequest<Maintenance[]>(`/maintenance${query}`, { method: "GET" });
}

export async function getMaintenanceWithToken(
  accessToken: string,
  status?: MaintenanceStatus
): Promise<Maintenance[]> {
  const query = status ? `?status=${status}` : "";
  return apiRequest<Maintenance[]>(`/maintenance${query}`, { method: "GET", accessToken });
}

export async function getMaintenanceById(id: string): Promise<Maintenance> {
  return apiRequest<Maintenance>(`/maintenance/${id}`, { method: "GET" });
}

export async function getMaintenanceByIdWithToken(accessToken: string, id: string): Promise<Maintenance> {
  return apiRequest<Maintenance>(`/maintenance/${id}`, { method: "GET", accessToken });
}

export async function createMaintenanceWithToken(
  accessToken: string,
  payload: CreateMaintenancePayload
): Promise<Maintenance> {
  return apiRequest<Maintenance>("/maintenance", {
    method: "POST",
    accessToken,
    body: JSON.stringify(payload)
  });
}

export async function updateMaintenanceStatus(
  id: string,
  payload: UpdateMaintenanceStatusPayload
): Promise<Maintenance> {
  return apiRequest<Maintenance>(`/maintenance/${id}/status`, {
    method: "PATCH",
    body: JSON.stringify(payload)
  });
}

export async function getMaintenanceReport(): Promise<MaintenanceReport> {
  return apiRequest<MaintenanceReport>("/reports/maintenance", { method: "GET" });
}

export async function getMaintenanceReportWithToken(accessToken: string): Promise<MaintenanceReport> {
  return apiRequest<MaintenanceReport>("/reports/maintenance", { method: "GET", accessToken });
}

export async function getSlaKpiReport(days = 30, contractPriority?: "P1" | "P2" | "P3"): Promise<SlaKpiReport> {
  const params = new URLSearchParams({ days: String(days) });
  if (contractPriority) {
    params.set("contractPriority", contractPriority);
  }
  return apiRequest<SlaKpiReport>(`/reports/kpi?${params.toString()}`, { method: "GET" });
}

export async function getSlaKpiReportWithToken(
  accessToken: string,
  days = 30,
  contractPriority?: "P1" | "P2" | "P3"
): Promise<SlaKpiReport> {
  const params = new URLSearchParams({ days: String(days) });
  if (contractPriority) {
    params.set("contractPriority", contractPriority);
  }
  return apiRequest<SlaKpiReport>(`/reports/kpi?${params.toString()}`, { method: "GET", accessToken });
}

export async function getTicketsAtRisk(limit = 8, warningMinutes = 120): Promise<SlaRiskReport> {
  const params = new URLSearchParams({
    limit: String(limit),
    warningMinutes: String(warningMinutes)
  });
  return apiRequest<SlaRiskReport>(`/reports/tickets-at-risk?${params.toString()}`, { method: "GET" });
}

export async function getTicketsAtRiskWithToken(
  accessToken: string,
  limit = 8,
  warningMinutes = 120
): Promise<SlaRiskReport> {
  const params = new URLSearchParams({
    limit: String(limit),
    warningMinutes: String(warningMinutes)
  });
  return apiRequest<SlaRiskReport>(`/reports/tickets-at-risk?${params.toString()}`, {
    method: "GET",
    accessToken
  });
}

export async function getSlaActionQueueWithToken(
  accessToken: string,
  limit = 8,
  warningMinutes = 120
): Promise<SlaActionQueueReport> {
  const params = new URLSearchParams({
    limit: String(limit),
    warningMinutes: String(warningMinutes)
  });
  return apiRequest<SlaActionQueueReport>(`/reports/sla-action-queue?${params.toString()}`, {
    method: "GET",
    accessToken
  });
}

export async function getSlaByClientReportWithToken(
  accessToken: string,
  days = 30,
  contractPriority?: "P1" | "P2" | "P3"
): Promise<SlaByClientReport> {
  const params = new URLSearchParams({ days: String(days) });
  if (contractPriority) {
    params.set("contractPriority", contractPriority);
  }
  return apiRequest<SlaByClientReport>(`/reports/sla-by-client?${params.toString()}`, {
    method: "GET",
    accessToken
  });
}

export async function updateKpiTargetsWithToken(
  accessToken: string,
  payload: KpiTargetsPayload
): Promise<SlaKpiReport["targets"] & { byPriority: SlaKpiReport["targetsByPriority"] }> {
  const result = await apiRequest<{
    gti: number;
    sla: number;
    byPriority: SlaKpiReport["targetsByPriority"];
  }>("/reports/kpi/targets", {
    method: "PATCH",
    accessToken,
    body: JSON.stringify(payload)
  });
  return result;
}

export async function getRoleDashboardsWithToken(accessToken: string): Promise<RoleDashboards> {
  return apiRequest<RoleDashboards>("/reports/roles", { method: "GET", accessToken });
}

export async function login(email: string, password: string): Promise<LoginResponse> {
  return apiRequest<LoginResponse>("/auth/login", {
    method: "POST",
    body: JSON.stringify({ email, password })
  });
}

export async function getMe(accessToken: string): Promise<AuthUser> {
  return apiRequest<AuthUser>("/auth/me", { method: "GET", accessToken });
}

export async function getUsers(accessToken: string): Promise<AdminUser[]> {
  return apiRequest<AdminUser[]>("/users", { method: "GET", accessToken });
}

export async function getEngineers(accessToken: string): Promise<AdminUser[]> {
  return apiRequest<AdminUser[]>("/users/engineers", { method: "GET", accessToken });
}

export async function createUser(accessToken: string, payload: CreateUserPayload): Promise<AdminUser> {
  return apiRequest<AdminUser>("/users", {
    method: "POST",
    accessToken,
    body: JSON.stringify(payload)
  });
}

export async function setUserActive(
  accessToken: string,
  userId: string,
  isActive: boolean
): Promise<AdminUser> {
  return apiRequest<AdminUser>(`/users/${userId}/status`, {
    method: "PATCH",
    accessToken,
    body: JSON.stringify({ isActive })
  });
}

export async function deleteUser(accessToken: string, userId: string): Promise<{ success: boolean }> {
  return apiRequest<{ success: boolean }>(`/users/${userId}`, {
    method: "DELETE",
    accessToken
  });
}

export async function assignTicketEngineer(
  accessToken: string,
  ticketId: string,
  assignedEngineerId?: string
) {
  return apiRequest<Ticket>(`/tickets/${ticketId}/assign`, {
    method: "PATCH",
    accessToken,
    body: JSON.stringify({ assignedEngineerId })
  });
}

export async function assignMaintenanceEngineer(
  accessToken: string,
  maintenanceId: string,
  assignedUserId?: string
) {
  return apiRequest<Maintenance>(`/maintenance/${maintenanceId}/assign`, {
    method: "PATCH",
    accessToken,
    body: JSON.stringify({ assignedUserId })
  });
}

export async function escalateTicket(
  accessToken: string,
  ticketId: string,
  reason?: string
): Promise<Ticket> {
  return apiRequest<Ticket>(`/tickets/${ticketId}/escalate`, {
    method: "PATCH",
    accessToken,
    body: JSON.stringify({ reason })
  });
}

export async function getAuditEvents(
  accessToken: string,
  entity: string,
  entityId: string
): Promise<AuditEvent[]> {
  return apiRequest<AuditEvent[]>(`/audit/${entity}/${entityId}`, {
    method: "GET",
    accessToken
  });
}

export async function getNotifications(
  accessToken: string,
  filter?: { type?: string; search?: string; includeRead?: boolean; grouped?: boolean }
): Promise<NotificationEvent[]> {
  const params = new URLSearchParams();
  if (filter?.type) params.set("type", filter.type);
  if (filter?.search) params.set("search", filter.search);
  if (filter?.includeRead) params.set("includeRead", "1");
  if (filter?.grouped === false) params.set("grouped", "0");
  const query = params.toString() ? `?${params.toString()}` : "";
  return apiRequest<NotificationEvent[]>(`/notifications${query}`, {
    method: "GET",
    accessToken
  });
}

export async function markNotificationReadWithToken(
  accessToken: string,
  ids: string[] | string
): Promise<{ success: boolean }> {
  const payload = Array.isArray(ids) ? { ids } : { id: ids };
  return apiRequest<{ success: boolean }>("/notifications/read", {
    method: "PATCH",
    accessToken,
    body: JSON.stringify(payload)
  });
}

export async function markNotificationUnreadWithToken(
  accessToken: string,
  ids: string[] | string
): Promise<{ success: boolean }> {
  const payload = Array.isArray(ids) ? { ids } : { id: ids };
  return apiRequest<{ success: boolean }>("/notifications/unread", {
    method: "PATCH",
    accessToken,
    body: JSON.stringify(payload)
  });
}
