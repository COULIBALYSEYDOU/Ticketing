import type { ContractsReport, MaintenanceReport, TicketsReport } from "./ticket-types";

export const emptyTicketsReport: TicketsReport = {
  total: 0,
  open: 0,
  closed: 0,
  closureRate: 0,
  byStatus: {},
  byPriority: {}
};

export const emptyContractsReport: ContractsReport = {
  total: 0,
  active: 0,
  expired: 0,
  expiringIn30Days: 0
};

export const emptyMaintenanceReport: MaintenanceReport = {
  total: 0,
  done: 0,
  pending: 0,
  byStatus: {},
  byType: {}
};
