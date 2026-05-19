import {
  getContractsReportWithToken,
  getMaintenanceReportWithToken,
  getTicketsReportWithToken
} from "./api";
import { emptyContractsReport, emptyMaintenanceReport, emptyTicketsReport } from "./empty-reports";
import type { ContractsReport, MaintenanceReport, TicketsReport } from "./ticket-types";

export type AggregatedReports = {
  tickets: TicketsReport;
  contracts: ContractsReport;
  maintenance: MaintenanceReport;
};

export async function loadAggregatedReportsForSession(accessToken: string | undefined): Promise<AggregatedReports> {
  if (!accessToken) {
    return {
      tickets: emptyTicketsReport,
      contracts: emptyContractsReport,
      maintenance: emptyMaintenanceReport
    };
  }
  try {
    const [tickets, contracts, maintenance] = await Promise.all([
      getTicketsReportWithToken(accessToken),
      getContractsReportWithToken(accessToken),
      getMaintenanceReportWithToken(accessToken)
    ]);
    return { tickets, contracts, maintenance };
  } catch {
    return {
      tickets: emptyTicketsReport,
      contracts: emptyContractsReport,
      maintenance: emptyMaintenanceReport
    };
  }
}

export async function loadTicketsReportForSession(accessToken: string | undefined): Promise<TicketsReport> {
  if (!accessToken) {
    return emptyTicketsReport;
  }
  try {
    return await getTicketsReportWithToken(accessToken);
  } catch {
    return emptyTicketsReport;
  }
}

export async function loadContractsReportForSession(accessToken: string | undefined): Promise<ContractsReport> {
  if (!accessToken) {
    return emptyContractsReport;
  }
  try {
    return await getContractsReportWithToken(accessToken);
  } catch {
    return emptyContractsReport;
  }
}

export async function loadMaintenanceReportForSession(accessToken: string | undefined): Promise<MaintenanceReport> {
  if (!accessToken) {
    return emptyMaintenanceReport;
  }
  try {
    return await getMaintenanceReportWithToken(accessToken);
  } catch {
    return emptyMaintenanceReport;
  }
}
