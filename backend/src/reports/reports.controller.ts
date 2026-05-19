import { Body, Controller, Get, Header, Patch, Query, Req, UseGuards } from "@nestjs/common";
import { ContractPriority, UserRole } from "@prisma/client";
import type { Request } from "express";
import type { AccessTokenPayload } from "../auth/auth.service";
import { prismaClientScopeForUser } from "../auth/access-scope.util";
import { ReportsService } from "./reports.service";
import { Roles } from "../auth/decorators/roles.decorator";
import { JwtAuthGuard } from "../auth/guards/jwt-auth.guard";
import { RolesGuard } from "../auth/guards/roles.guard";

type AuthedRequest = Request & { user: AccessTokenPayload };

@Controller("reports")
export class ReportsController {
  constructor(private readonly reportsService: ReportsService) {}

  private parsePeriodDays(days?: string): number {
    const parsed = Number.parseInt(days ?? "30", 10);
    return Number.isNaN(parsed) || parsed <= 0 ? 30 : Math.min(parsed, 365);
  }

  private parseContractPriority(value?: string): ContractPriority | undefined {
    if (!value) {
      return undefined;
    }
    if (value === "P1" || value === "P2" || value === "P3") {
      return value;
    }
    return undefined;
  }

  @Get("export/tickets.csv")
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.SUPER_ADMIN, UserRole.ENGINEER, UserRole.COMMERCIAL)
  @Header("Content-Type", "text/csv; charset=utf-8")
  @Header("Content-Disposition", 'attachment; filename="rapport-tickets.csv"')
  exportTicketsCsv() {
    return this.reportsService.exportTicketsCsv();
  }

  @Get("export/contracts.csv")
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.SUPER_ADMIN, UserRole.ENGINEER, UserRole.COMMERCIAL)
  @Header("Content-Type", "text/csv; charset=utf-8")
  @Header("Content-Disposition", 'attachment; filename="rapport-contrats.csv"')
  exportContractsCsv() {
    return this.reportsService.exportContractsCsv();
  }

  @Get("export/maintenance.csv")
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.SUPER_ADMIN, UserRole.ENGINEER, UserRole.COMMERCIAL)
  @Header("Content-Type", "text/csv; charset=utf-8")
  @Header("Content-Disposition", 'attachment; filename="rapport-maintenance.csv"')
  exportMaintenanceCsv() {
    return this.reportsService.exportMaintenanceCsv();
  }

  @Get("export/summary.json")
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.SUPER_ADMIN, UserRole.ENGINEER, UserRole.COMMERCIAL)
  exportSummaryJson() {
    return this.reportsService.exportSummaryJson();
  }

  @Get("export/kpi.csv")
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.SUPER_ADMIN, UserRole.ENGINEER, UserRole.COMMERCIAL)
  @Header("Content-Type", "text/csv; charset=utf-8")
  @Header("Content-Disposition", 'attachment; filename="rapport-kpi-sla.csv"')
  exportKpiCsv(@Query("days") days?: string, @Query("contractPriority") contractPriority?: string) {
    return this.reportsService.exportKpiCsv(
      this.parsePeriodDays(days),
      this.parseContractPriority(contractPriority)
    );
  }

  @Get("export/management.csv")
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.SUPER_ADMIN, UserRole.ENGINEER, UserRole.COMMERCIAL)
  @Header("Content-Type", "text/csv; charset=utf-8")
  @Header("Content-Disposition", 'attachment; filename="rapport-management.csv"')
  exportManagementCsv(@Query("days") days?: string, @Query("contractPriority") contractPriority?: string) {
    return this.reportsService.exportManagementCsv(
      this.parsePeriodDays(days),
      this.parseContractPriority(contractPriority)
    );
  }

  @Get("tickets")
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.SUPER_ADMIN, UserRole.ENGINEER, UserRole.COMMERCIAL, UserRole.CLIENT)
  getTicketsReport(@Req() req: AuthedRequest) {
    return this.reportsService.getTicketsReport(prismaClientScopeForUser(req.user));
  }

  @Get("contracts")
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.SUPER_ADMIN, UserRole.ENGINEER, UserRole.COMMERCIAL, UserRole.CLIENT)
  getContractsReport(@Req() req: AuthedRequest) {
    return this.reportsService.getContractsReport(prismaClientScopeForUser(req.user));
  }

  @Get("maintenance")
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.SUPER_ADMIN, UserRole.ENGINEER, UserRole.COMMERCIAL, UserRole.CLIENT)
  getMaintenanceReport(@Req() req: AuthedRequest) {
    return this.reportsService.getMaintenanceReport(prismaClientScopeForUser(req.user));
  }

  @Get("kpi")
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.SUPER_ADMIN, UserRole.ENGINEER, UserRole.COMMERCIAL, UserRole.CLIENT)
  getSlaKpiReport(
    @Req() req: AuthedRequest,
    @Query("days") days?: string,
    @Query("contractPriority") contractPriority?: string
  ) {
    return this.reportsService.getSlaKpiReport(
      this.parsePeriodDays(days),
      this.parseContractPriority(contractPriority),
      prismaClientScopeForUser(req.user)
    );
  }

  @Get("sla-by-client")
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.SUPER_ADMIN, UserRole.ENGINEER, UserRole.COMMERCIAL, UserRole.CLIENT)
  getSlaByClientReport(
    @Req() req: AuthedRequest,
    @Query("days") days?: string,
    @Query("contractPriority") contractPriority?: string
  ) {
    return this.reportsService.getSlaByClientReport(
      this.parsePeriodDays(days),
      this.parseContractPriority(contractPriority),
      prismaClientScopeForUser(req.user)
    );
  }

  @Get("tickets-at-risk")
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.SUPER_ADMIN, UserRole.ENGINEER, UserRole.COMMERCIAL, UserRole.CLIENT)
  getTicketsAtRisk(
    @Req() req: AuthedRequest,
    @Query("limit") limit?: string,
    @Query("warningMinutes") warningMinutes?: string
  ) {
    const parsedLimit = Number.parseInt(limit ?? "8", 10);
    const parsedWarning = Number.parseInt(warningMinutes ?? "120", 10);
    const safeLimit = Number.isNaN(parsedLimit) ? 8 : Math.min(Math.max(parsedLimit, 1), 50);
    const safeWarning = Number.isNaN(parsedWarning) ? 120 : Math.min(Math.max(parsedWarning, 5), 1440);
    return this.reportsService.getTicketsAtRisk(safeLimit, safeWarning, prismaClientScopeForUser(req.user));
  }

  @Get("sla-action-queue")
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.SUPER_ADMIN, UserRole.ENGINEER, UserRole.COMMERCIAL, UserRole.CLIENT)
  getSlaActionQueue(
    @Req() req: AuthedRequest,
    @Query("limit") limit?: string,
    @Query("warningMinutes") warningMinutes?: string
  ) {
    const parsedLimit = Number.parseInt(limit ?? "8", 10);
    const parsedWarning = Number.parseInt(warningMinutes ?? "120", 10);
    const safeLimit = Number.isNaN(parsedLimit) ? 8 : Math.min(Math.max(parsedLimit, 1), 50);
    const safeWarning = Number.isNaN(parsedWarning) ? 120 : Math.min(Math.max(parsedWarning, 5), 1440);
    return this.reportsService.getSlaActionQueue(safeLimit, safeWarning, prismaClientScopeForUser(req.user));
  }

  @Patch("kpi/targets")
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.SUPER_ADMIN)
  updateKpiTargets(
    @Body()
    body: {
      gti: number;
      sla: number;
      byPriority: {
        P1: { gti: number; sla: number };
        P2: { gti: number; sla: number };
        P3: { gti: number; sla: number };
      };
    }
  ) {
    return this.reportsService.updateTargets(body);
  }

  @Get("roles")
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.SUPER_ADMIN, UserRole.ENGINEER, UserRole.CLIENT, UserRole.COMMERCIAL)
  getRoleDashboards(@Req() req: AuthedRequest) {
    return this.reportsService.getRoleDashboards(req.user);
  }
}
