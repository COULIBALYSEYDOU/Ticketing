export const ticketPriorities = ["LOW", "MEDIUM", "HIGH", "CRITICAL"] as const;
export const incidentImpacts = ["HIGH", "MEDIUM", "LOW"] as const;
export const incidentUrgencies = ["URGENT", "MEDIUM", "LOW"] as const;
export const contractPriorities = ["P1", "P2", "P3"] as const;
export const ticketStatuses = [
  "OPEN",
  "IN_PROGRESS",
  "PENDING_CUSTOMER",
  "ESCALATED",
  "CLOSED"
] as const;

export type TicketPriority = (typeof ticketPriorities)[number];
export type IncidentImpact = (typeof incidentImpacts)[number];
export type IncidentUrgency = (typeof incidentUrgencies)[number];
export type ContractPriority = (typeof contractPriorities)[number];
export type TicketStatus = (typeof ticketStatuses)[number];

export type Ticket = {
  id: string;
  title: string;
  description: string;
  priority: TicketPriority;
  impact: IncidentImpact;
  urgency: IncidentUrgency;
  contractPriority: ContractPriority;
  status: TicketStatus;
  gtiDueAt: string | null;
  slaDueAt: string | null;
  ackAt: string | null;
  resolvedAt: string | null;
  clientId: string;
  equipmentId: string | null;
  assignedEngineerId: string | null;
  createdAt: string;
  updatedAt: string;
  client?: {
    id: string;
    name: string;
  };
  equipment?: {
    id: string;
    serialNumber: string;
    label: string | null;
  } | null;
};

export type CreateTicketPayload = {
  title: string;
  description: string;
  priority: TicketPriority;
  impact?: IncidentImpact;
  urgency?: IncidentUrgency;
  clientId: string;
  equipmentId?: string;
  assignedEngineerId?: string;
  /** ISO 8601. Si absent, le serveur enregistre la date actuelle. */
  createdAt?: string;
};

export type ClientOption = {
  id: string;
  name: string;
  email?: string | null;
};

export type CreateClientPayload = {
  name: string;
  email: string;
  phone?: string;
};

export type EquipmentOption = {
  id: string;
  serialNumber: string;
  label?: string | null;
  clientId: string;
};

export type Contract = {
  id: string;
  contractNumber: string;
  clientId: string;
  validFrom: string;
  validTo: string;
  createdAt: string;
  updatedAt: string;
  client?: {
    id: string;
    name: string;
    email?: string | null;
  };
};

export type CreateContractPayload = {
  contractNumber: string;
  clientId: string;
  validFrom: string;
  validTo: string;
};

export type RenewContractPayload = {
  validFrom: string;
  validTo: string;
};

export type TicketsReport = {
  total: number;
  open: number;
  closed: number;
  closureRate: number;
  byStatus: Record<string, number>;
  byPriority: Record<string, number>;
};

export type ContractsReport = {
  total: number;
  active: number;
  expired: number;
  expiringIn30Days: number;
};

export const maintenanceTypes = ["PREVENTIVE", "CURATIVE"] as const;
export const maintenanceStatuses = ["PLANNED", "IN_PROGRESS", "DONE"] as const;

export type MaintenanceType = (typeof maintenanceTypes)[number];
export type MaintenanceStatus = (typeof maintenanceStatuses)[number];

export type Maintenance = {
  id: string;
  type: MaintenanceType;
  status: MaintenanceStatus;
  scheduledAt: string;
  performedAt: string | null;
  reportPdfUrl: string | null;
  clientId: string;
  equipmentId: string | null;
  assignedUserId: string | null;
  createdAt: string;
  updatedAt: string;
};

export type CreateMaintenancePayload = {
  type: MaintenanceType;
  status?: MaintenanceStatus;
  scheduledAt: string;
  clientId: string;
  equipmentId?: string;
  assignedUserId?: string;
  reportPdfUrl?: string;
};

export type UpdateMaintenanceStatusPayload = {
  status: MaintenanceStatus;
  performedAt?: string;
  reportPdfUrl?: string;
};

export type MaintenanceReport = {
  total: number;
  done: number;
  pending: number;
  byStatus: Record<string, number>;
  byType: Record<string, number>;
};

export type SlaKpiReport = {
  periodDays: number;
  contractPriority: ContractPriority | null;
  generatedAt: string;
  scope: {
    totalTickets: number;
    ackedTickets: number;
    resolvedTickets: number;
    gtiEligibleTickets: number;
    slaEligibleTickets: number;
  };
  averages: {
    mttaMinutes: number;
    mttrMinutes: number;
  };
  compliance: {
    gtiRate: number;
    slaRate: number;
    gtiCompliantCount: number;
    slaCompliantCount: number;
  };
  byContractPriority: Record<string, number>;
  byPriorityDetails: Array<{
    priority: ContractPriority;
    totalTickets: number;
    mttaMinutes: number;
    mttrMinutes: number;
    gtiRate: number;
    slaRate: number;
  }>;
  trends: Array<{
    day: string;
    label: string;
    totalTickets: number;
    mttaMinutes: number;
    mttrMinutes: number;
    gtiRate: number;
    slaRate: number;
  }>;
  targets: {
    gti: number;
    sla: number;
  };
  targetsByPriority: Record<ContractPriority, { gti: number; sla: number }>;
};

export type SlaRiskReport = {
  generatedAt: string;
  warningMinutes: number;
  totalAtRisk: number;
  overdueCount: number;
  byPriority: Record<string, number>;
  windows: {
    overdue: number;
    dueIn30m: number;
    dueIn60m: number;
    dueIn120m: number;
  };
  items: Array<{
    id: string;
    clientId?: string;
    title: string;
    status: TicketStatus;
    contractPriority: ContractPriority;
    clientName: string;
    slaDueAt: string;
    remainingMinutes: number;
    riskLevel: "AT_RISK" | "OVERDUE";
  }>;
};

export type SlaActionQueueReport = {
  generatedAt: string;
  warningMinutes: number;
  total: number;
  summary: {
    assign: number;
    escalate: number;
    followUp: number;
  };
  actions: Array<{
    ticketId: string;
    title: string;
    contractPriority: ContractPriority;
    status: TicketStatus;
    riskLevel: "AT_RISK" | "OVERDUE";
    remainingMinutes: number;
    actionType: "ASSIGN" | "ESCALATE" | "FOLLOW_UP";
    reason: string;
    priorityScore: number;
  }>;
};

export type SlaByClientReport = {
  generatedAt: string;
  periodDays: number;
  contractPriority: ContractPriority | null;
  totalClients: number;
  totalTickets: number;
  clients: Array<{
    clientId: string;
    clientName: string;
    totalTickets: number;
    activeContracts: number;
    totalContracts: number;
    nextContractEnd: string | null;
    contractNumbers: string[];
    overdueOpenTickets: number;
    mttaMinutes: number;
    mttrMinutes: number;
    gtiRate: number;
    slaRate: number;
    recurringIncidentCount: number;
    riskScore: number;
    riskLevel: "CRITICAL" | "WARNING" | "OK";
  }>;
  topRecurringIncidents: Array<{
    title: string;
    count: number;
    clients: string[];
  }>;
  recurringTrends: Array<{
    week: string;
    label: string;
    recurringCount: number;
    uniqueRecurringTitles: number;
  }>;
};

export type KpiTargetsPayload = {
  gti: number;
  sla: number;
  byPriority: Record<ContractPriority, { gti: number; sla: number }>;
};

export const dashboardRoles = ["CLIENT", "COMMERCIAL", "ENGINEER", "SUPER_ADMIN"] as const;
export type DashboardRole = (typeof dashboardRoles)[number];

export type RoleMetric = {
  label: string;
  value: number;
};

export type RoleDashboard = {
  title: string;
  metrics: RoleMetric[];
};

export type RoleDashboards = Record<DashboardRole, RoleDashboard>;

export type UserRole = "CLIENT" | "COMMERCIAL" | "ENGINEER" | "SUPER_ADMIN";

export type AuthUser = {
  id: string;
  fullName: string;
  email: string;
  role: UserRole;
  /** Present pour les comptes CLIENT rattaches a un client catalogue. */
  clientId?: string | null;
  isActive?: boolean;
};

export type LoginResponse = {
  accessToken: string;
  refreshToken: string;
  user: AuthUser;
};

export type AdminUser = {
  id: string;
  fullName: string;
  email: string;
  role: UserRole;
  clientId?: string | null;
  isActive: boolean;
  createdAt?: string;
};

export type EngineerOption = {
  id: string;
  fullName: string;
  email: string;
};

export type CreateUserPayload = {
  fullName: string;
  email: string;
  password: string;
  role: UserRole;
  clientId?: string;
};

export type AuditEvent = {
  at: string;
  actorId?: string;
  action: string;
  entity: string;
  entityId: string;
  details?: Record<string, unknown>;
};

export type NotificationEvent = {
  id: string;
  at: string;
  type: string;
  message: string;
  recipient?: string;
  isRead?: boolean;
  repeatCount?: number;
  sourceIds?: string[];
  metadata?: Record<string, unknown>;
};
