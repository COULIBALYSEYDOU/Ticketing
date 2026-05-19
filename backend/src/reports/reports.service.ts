import { Injectable } from "@nestjs/common";
import { ContractPriority, TicketStatus } from "@prisma/client";
import type { AccessTokenPayload } from "../auth/auth.service";
import { prismaClientScopeForUser } from "../auth/access-scope.util";
import { NotificationService } from "../ops/notification.service";
import { PrismaService } from "../prisma/prisma.service";

@Injectable()
export class ReportsService {
  private readonly slaNotifyCache = new Map<string, number>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly notificationService: NotificationService
  ) {}

  private toDayKey(date: Date): string {
    return date.toISOString().slice(0, 10);
  }

  private toWeekKey(date: Date): string {
    const day = date.getUTCDay();
    const diffToMonday = day === 0 ? -6 : 1 - day;
    const monday = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
    monday.setUTCDate(monday.getUTCDate() + diffToMonday);
    return monday.toISOString().slice(0, 10);
  }

  /** JJ/MM a partir d'une cle YYYY-MM-DD (sans Intl : identique partout, evite ecarts SSR/client). */
  private formatDayKeyFrDdMm(dayKey: string): string {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dayKey);
    if (!m) {
      return dayKey;
    }
    return `${m[3]}/${m[2]}`;
  }

  private normalizeIncidentTitle(title: string): string {
    return title
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/[^\w\s]/g, " ")
      .replace(/\s+/g, " ")
      .trim();
  }

  private static readonly DEFAULT_TARGETS = {
    gti: 90,
    sla: 90,
    byPriority: {
      P1: { gti: 95, sla: 95 },
      P2: { gti: 90, sla: 90 },
      P3: { gti: 85, sla: 85 }
    }
  } as const;

  private clampTarget(value: number): number {
    return Math.min(Math.max(Math.round(value), 50), 100);
  }

  private async getTargets() {
    const defaults = ReportsService.DEFAULT_TARGETS;
    const settings = await this.prisma.kpiTargetSettings.upsert({
      where: { id: "default" },
      update: {},
      create: { id: "default" }
    });
    return {
      gti: settings.gti ?? defaults.gti,
      sla: settings.sla ?? defaults.sla,
      byPriority: {
        P1: { gti: settings.p1Gti ?? defaults.byPriority.P1.gti, sla: settings.p1Sla ?? defaults.byPriority.P1.sla },
        P2: { gti: settings.p2Gti ?? defaults.byPriority.P2.gti, sla: settings.p2Sla ?? defaults.byPriority.P2.sla },
        P3: { gti: settings.p3Gti ?? defaults.byPriority.P3.gti, sla: settings.p3Sla ?? defaults.byPriority.P3.sla }
      }
    };
  }

  async updateTargets(input: {
    gti: number;
    sla: number;
    byPriority: {
      P1: { gti: number; sla: number };
      P2: { gti: number; sla: number };
      P3: { gti: number; sla: number };
    };
  }) {
    await this.prisma.kpiTargetSettings.upsert({
      where: { id: "default" },
      update: {
        gti: this.clampTarget(input.gti),
        sla: this.clampTarget(input.sla),
        p1Gti: this.clampTarget(input.byPriority.P1.gti),
        p1Sla: this.clampTarget(input.byPriority.P1.sla),
        p2Gti: this.clampTarget(input.byPriority.P2.gti),
        p2Sla: this.clampTarget(input.byPriority.P2.sla),
        p3Gti: this.clampTarget(input.byPriority.P3.gti),
        p3Sla: this.clampTarget(input.byPriority.P3.sla)
      },
      create: {
        id: "default",
        gti: this.clampTarget(input.gti),
        sla: this.clampTarget(input.sla),
        p1Gti: this.clampTarget(input.byPriority.P1.gti),
        p1Sla: this.clampTarget(input.byPriority.P1.sla),
        p2Gti: this.clampTarget(input.byPriority.P2.gti),
        p2Sla: this.clampTarget(input.byPriority.P2.sla),
        p3Gti: this.clampTarget(input.byPriority.P3.gti),
        p3Sla: this.clampTarget(input.byPriority.P3.sla)
      }
    });
    return this.getTargets();
  }

  async getSlaKpiReport(periodDays = 30, contractPriority?: ContractPriority, scope?: { clientId: string }) {
    const targets = await this.getTargets();
    return this.getSlaKpiReportWithTargets(periodDays, contractPriority, targets, scope);
  }

  async getSlaKpiReportWithTargets(
    periodDays: number,
    contractPriority: ContractPriority | undefined,
    targets: {
      gti: number,
      sla: number,
      byPriority: {
        P1: { gti: number; sla: number },
        P2: { gti: number; sla: number },
        P3: { gti: number; sla: number }
      }
    },
    scope?: { clientId: string }
  ) {
    const now = new Date();
    const periodStart = new Date(now);
    periodStart.setDate(periodStart.getDate() - periodDays);

    const tickets = await this.prisma.ticket.findMany({
      where: {
        createdAt: { gte: periodStart },
        ...(contractPriority ? { contractPriority } : {}),
        ...(scope?.clientId ? { clientId: scope.clientId } : {})
      },
      select: {
        id: true,
        createdAt: true,
        contractPriority: true,
        gtiDueAt: true,
        slaDueAt: true,
        ackAt: true,
        resolvedAt: true
      }
    });

    const ackedTickets = tickets.filter((t) => t.ackAt);
    const resolvedTickets = tickets.filter((t) => t.resolvedAt);
    const gtiEligible = tickets.filter((t) => t.gtiDueAt && t.ackAt);
    const slaEligible = tickets.filter((t) => t.slaDueAt && t.resolvedAt);

    const averageAckMinutes =
      ackedTickets.length === 0
        ? 0
        : ackedTickets.reduce((sum, t) => sum + (t.ackAt!.getTime() - t.createdAt.getTime()) / 60000, 0) /
          ackedTickets.length;

    const averageResolutionMinutes =
      resolvedTickets.length === 0
        ? 0
        : resolvedTickets.reduce((sum, t) => sum + (t.resolvedAt!.getTime() - t.createdAt.getTime()) / 60000, 0) /
          resolvedTickets.length;

    const gtiCompliantCount = gtiEligible.filter((t) => t.ackAt!.getTime() <= t.gtiDueAt!.getTime()).length;
    const slaCompliantCount = slaEligible.filter(
      (t) => t.resolvedAt!.getTime() <= t.slaDueAt!.getTime()
    ).length;

    const byContractPriority = tickets.reduce<Record<string, number>>((acc, ticket) => {
      acc[ticket.contractPriority] = (acc[ticket.contractPriority] ?? 0) + 1;
      return acc;
    }, {});
    const priorities: ContractPriority[] = [ContractPriority.P1, ContractPriority.P2, ContractPriority.P3];
    const byPriorityDetails = priorities.map((priority) => {
      const scoped = tickets.filter((ticket) => ticket.contractPriority === priority);
      const scopedAcked = scoped.filter((ticket) => ticket.ackAt);
      const scopedResolved = scoped.filter((ticket) => ticket.resolvedAt);
      const scopedGtiEligible = scoped.filter((ticket) => ticket.gtiDueAt && ticket.ackAt);
      const scopedSlaEligible = scoped.filter((ticket) => ticket.slaDueAt && ticket.resolvedAt);

      const mttaMinutes =
        scopedAcked.length === 0
          ? 0
          : Number(
              (
                scopedAcked.reduce(
                  (sum, ticket) => sum + (ticket.ackAt!.getTime() - ticket.createdAt.getTime()) / 60000,
                  0
                ) / scopedAcked.length
              ).toFixed(2)
            );
      const mttrMinutes =
        scopedResolved.length === 0
          ? 0
          : Number(
              (
                scopedResolved.reduce(
                  (sum, ticket) => sum + (ticket.resolvedAt!.getTime() - ticket.createdAt.getTime()) / 60000,
                  0
                ) / scopedResolved.length
              ).toFixed(2)
            );
      const gtiRate =
        scopedGtiEligible.length === 0
          ? 0
          : Number(
              (
                (scopedGtiEligible.filter((ticket) => ticket.ackAt!.getTime() <= ticket.gtiDueAt!.getTime()).length /
                  scopedGtiEligible.length) *
                100
              ).toFixed(2)
            );
      const slaRate =
        scopedSlaEligible.length === 0
          ? 0
          : Number(
              (
                (scopedSlaEligible.filter(
                  (ticket) => ticket.resolvedAt!.getTime() <= ticket.slaDueAt!.getTime()
                ).length /
                  scopedSlaEligible.length) *
                100
              ).toFixed(2)
            );

      return {
        priority,
        totalTickets: scoped.length,
        mttaMinutes,
        mttrMinutes,
        gtiRate,
        slaRate
      };
    });

    const trendsMap = new Map<
      string,
      {
        total: number;
        ackMinutes: number[];
        resolveMinutes: number[];
        gtiEligible: number;
        gtiCompliant: number;
        slaEligible: number;
        slaCompliant: number;
      }
    >();

    for (const ticket of tickets) {
      const key = this.toDayKey(ticket.createdAt);
      const existing = trendsMap.get(key) ?? {
        total: 0,
        ackMinutes: [],
        resolveMinutes: [],
        gtiEligible: 0,
        gtiCompliant: 0,
        slaEligible: 0,
        slaCompliant: 0
      };
      existing.total += 1;

      if (ticket.ackAt) {
        existing.ackMinutes.push((ticket.ackAt.getTime() - ticket.createdAt.getTime()) / 60000);
      }
      if (ticket.resolvedAt) {
        existing.resolveMinutes.push((ticket.resolvedAt.getTime() - ticket.createdAt.getTime()) / 60000);
      }
      if (ticket.gtiDueAt && ticket.ackAt) {
        existing.gtiEligible += 1;
        if (ticket.ackAt.getTime() <= ticket.gtiDueAt.getTime()) {
          existing.gtiCompliant += 1;
        }
      }
      if (ticket.slaDueAt && ticket.resolvedAt) {
        existing.slaEligible += 1;
        if (ticket.resolvedAt.getTime() <= ticket.slaDueAt.getTime()) {
          existing.slaCompliant += 1;
        }
      }

      trendsMap.set(key, existing);
    }

    const trends = Array.from(trendsMap.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([day, data]) => {
        return {
          day,
          label: this.formatDayKeyFrDdMm(day),
          totalTickets: data.total,
          mttaMinutes:
            data.ackMinutes.length === 0
              ? 0
              : Number((data.ackMinutes.reduce((sum, value) => sum + value, 0) / data.ackMinutes.length).toFixed(2)),
          mttrMinutes:
            data.resolveMinutes.length === 0
              ? 0
              : Number(
                  (data.resolveMinutes.reduce((sum, value) => sum + value, 0) / data.resolveMinutes.length).toFixed(2)
                ),
          gtiRate:
            data.gtiEligible === 0 ? 0 : Number(((data.gtiCompliant / data.gtiEligible) * 100).toFixed(2)),
          slaRate:
            data.slaEligible === 0 ? 0 : Number(((data.slaCompliant / data.slaEligible) * 100).toFixed(2))
        };
      });
    return {
      periodDays,
      contractPriority: contractPriority ?? null,
      generatedAt: now.toISOString(),
      scope: {
        totalTickets: tickets.length,
        ackedTickets: ackedTickets.length,
        resolvedTickets: resolvedTickets.length,
        gtiEligibleTickets: gtiEligible.length,
        slaEligibleTickets: slaEligible.length
      },
      averages: {
        mttaMinutes: Number(averageAckMinutes.toFixed(2)),
        mttrMinutes: Number(averageResolutionMinutes.toFixed(2))
      },
      compliance: {
        gtiRate: gtiEligible.length === 0 ? 0 : Number(((gtiCompliantCount / gtiEligible.length) * 100).toFixed(2)),
        slaRate: slaEligible.length === 0 ? 0 : Number(((slaCompliantCount / slaEligible.length) * 100).toFixed(2)),
        gtiCompliantCount,
        slaCompliantCount
      },
      byContractPriority,
      byPriorityDetails,
      trends,
      targets: {
        gti: targets.gti,
        sla: targets.sla
      },
      targetsByPriority: targets.byPriority
    };
  }

  async getTicketsReport(scope?: { clientId: string }) {
    const where = scope?.clientId ? { clientId: scope.clientId } : {};
    const [total, closed, statusGroups, priorityGroups] = await Promise.all([
      this.prisma.ticket.count({ where }),
      this.prisma.ticket.count({ where: { ...where, status: "CLOSED" } }),
      this.prisma.ticket.groupBy({
        by: ["status"],
        where,
        _count: { _all: true }
      }),
      this.prisma.ticket.groupBy({
        by: ["priority"],
        where,
        _count: { _all: true }
      })
    ]);

    const byStatus = statusGroups.reduce<Record<string, number>>((acc, item) => {
      acc[item.status] = item._count._all;
      return acc;
    }, {});

    const byPriority = priorityGroups.reduce<Record<string, number>>((acc, item) => {
      acc[item.priority] = item._count._all;
      return acc;
    }, {});

    const open = total - closed;
    const closureRate = total === 0 ? 0 : Math.round((closed / total) * 100);

    return {
      total,
      open,
      closed,
      closureRate,
      byStatus,
      byPriority
    };
  }

  async getContractsReport(scope?: { clientId: string }) {
    const where = scope?.clientId ? { clientId: scope.clientId } : {};
    const [total, contracts] = await Promise.all([
      this.prisma.contract.count({ where }),
      this.prisma.contract.findMany({
        where,
        select: { validTo: true }
      })
    ]);

    const now = new Date();
    const active = contracts.filter((contract) => contract.validTo >= now).length;
    const expired = total - active;
    const expiringIn30Days = contracts.filter((contract) => {
      const diffMs = contract.validTo.getTime() - now.getTime();
      const diffDays = diffMs / (1000 * 60 * 60 * 24);
      return diffDays >= 0 && diffDays <= 30;
    }).length;

    return {
      total,
      active,
      expired,
      expiringIn30Days
    };
  }

  async getMaintenanceReport(scope?: { clientId: string }) {
    const where = scope?.clientId ? { clientId: scope.clientId } : {};
    const [total, statusGroups, typeGroups, done] = await Promise.all([
      this.prisma.maintenance.count({ where }),
      this.prisma.maintenance.groupBy({
        by: ["status"],
        where,
        _count: { _all: true }
      }),
      this.prisma.maintenance.groupBy({
        by: ["type"],
        where,
        _count: { _all: true }
      }),
      this.prisma.maintenance.count({ where: { ...where, status: "DONE" } })
    ]);

    const byStatus = statusGroups.reduce<Record<string, number>>((acc, item) => {
      acc[item.status] = item._count._all;
      return acc;
    }, {});

    const byType = typeGroups.reduce<Record<string, number>>((acc, item) => {
      acc[item.type] = item._count._all;
      return acc;
    }, {});

    return {
      total,
      done,
      pending: total - done,
      byStatus,
      byType
    };
  }

  async getRoleDashboards(user: AccessTokenPayload) {
    const scope = prismaClientScopeForUser(user);
    const ticketWhere = scope?.clientId ? { clientId: scope.clientId } : {};
    const maintWhere = scope?.clientId ? { clientId: scope.clientId } : {};

    const [tickets, contracts, maintenance, users, kpi] = await Promise.all([
      this.getTicketsReport(scope),
      this.getContractsReport(scope),
      this.getMaintenanceReport(scope),
      scope ? Promise.resolve(0) : this.prisma.user.count(),
      this.getSlaKpiReport(30, undefined, scope)
    ]);

    const [escalatedTickets, engineerAssignedTickets, engineerAssignedMaintenance] = await Promise.all([
      this.prisma.ticket.count({ where: { ...ticketWhere, status: "ESCALATED" } }),
      this.prisma.ticket.count({ where: { ...ticketWhere, assignedEngineerId: { not: null } } }),
      this.prisma.maintenance.count({ where: { ...maintWhere, assignedUserId: { not: null } } })
    ]);

    return {
      CLIENT: {
        title: "Vue Client",
        metrics: [
          { label: "Tickets ouverts", value: tickets.open },
          { label: "Tickets clotures", value: tickets.closed },
          { label: "Maintenances planifiees", value: maintenance.byStatus.PLANNED ?? 0 },
          { label: "Contrats actifs", value: contracts.active }
        ]
      },
      COMMERCIAL: {
        title: "Vue Commerciale",
        metrics: [
          { label: "Contrats actifs", value: contracts.active },
          { label: "Contrats expires", value: contracts.expired },
          { label: "Echeance 30 jours", value: contracts.expiringIn30Days },
          { label: "Total contrats", value: contracts.total }
        ]
      },
      ENGINEER: {
        title: "Vue Ingenieur",
        metrics: [
          { label: "Tickets en cours", value: tickets.byStatus.IN_PROGRESS ?? 0 },
          { label: "Tickets escalades", value: escalatedTickets },
          { label: "Respect GTI (%)", value: kpi.compliance.gtiRate },
          { label: "Maintenances en cours", value: maintenance.byStatus.IN_PROGRESS ?? 0 }
        ]
      },
      SUPER_ADMIN: {
        title: "Vue Super Admin",
        metrics: [
          { label: "Utilisateurs", value: users },
          { label: "Tickets total", value: tickets.total },
          { label: "Respect SLA (%)", value: kpi.compliance.slaRate },
          { label: "Interventions assignees", value: engineerAssignedTickets + engineerAssignedMaintenance }
        ]
      }
    };
  }

  async getTicketsAtRisk(limit = 8, warningMinutes = 120, scope?: { clientId: string }) {
    const now = new Date();
    const rows = await this.prisma.ticket.findMany({
      where: {
        status: { not: TicketStatus.CLOSED },
        slaDueAt: { not: null },
        resolvedAt: null,
        ...(scope?.clientId ? { clientId: scope.clientId } : {})
      },
      orderBy: { slaDueAt: "asc" },
      take: 500,
      include: {
        client: { select: { id: true, name: true } }
      }
    });

    const items = rows
      .map((ticket) => {
        const dueAt = ticket.slaDueAt!;
        const remainingMinutes = Math.round((dueAt.getTime() - now.getTime()) / 60000);
        const riskLevel = remainingMinutes < 0 ? "OVERDUE" : remainingMinutes <= warningMinutes ? "AT_RISK" : "OK";
        return {
          id: ticket.id,
          clientId: ticket.clientId,
          title: ticket.title,
          status: ticket.status,
          assignedEngineerId: ticket.assignedEngineerId,
          contractPriority: ticket.contractPriority,
          clientName: ticket.client?.name ?? ticket.clientId,
          slaDueAt: dueAt.toISOString(),
          remainingMinutes,
          riskLevel
        };
      })
      .filter((item) => item.riskLevel !== "OK")
      .sort((a, b) => a.remainingMinutes - b.remainingMinutes)
      .slice(0, Math.min(Math.max(limit, 1), 50));

    await Promise.all(
      items.map(async (item) => {
        const key = `${item.id}:${item.riskLevel}`;
        const nowMs = Date.now();
        const lastMs = this.slaNotifyCache.get(key) ?? 0;
        // Anti-spam: max one notification per ticket/risk level every 30 minutes
        if (nowMs - lastMs < 30 * 60 * 1000) {
          return;
        }
        this.slaNotifyCache.set(key, nowMs);
        const type = item.riskLevel === "OVERDUE" ? "SLA_OVERDUE" : "SLA_AT_RISK";
        const timing =
          item.riskLevel === "OVERDUE"
            ? `retard de ${Math.abs(item.remainingMinutes)} min`
            : `${item.remainingMinutes} min restantes`;
        await this.notificationService.notify({
          type,
          message: `[${item.contractPriority}] ${item.title} - ${timing}`,
          metadata: {
            ticketId: item.id,
            clientId: item.clientId,
            contractPriority: item.contractPriority,
            riskLevel: item.riskLevel,
            slaDueAt: item.slaDueAt,
            remainingMinutes: item.remainingMinutes
          }
        });
      })
    );

    const overdueCount = items.filter((item) => item.riskLevel === "OVERDUE").length;
    const byPriority = items.reduce<Record<string, number>>((acc, item) => {
      acc[item.contractPriority] = (acc[item.contractPriority] ?? 0) + 1;
      return acc;
    }, {});
    const windows = {
      overdue: items.filter((item) => item.remainingMinutes < 0).length,
      dueIn30m: items.filter((item) => item.remainingMinutes >= 0 && item.remainingMinutes <= 30).length,
      dueIn60m: items.filter((item) => item.remainingMinutes > 30 && item.remainingMinutes <= 60).length,
      dueIn120m: items.filter((item) => item.remainingMinutes > 60 && item.remainingMinutes <= 120).length
    };
    return {
      generatedAt: now.toISOString(),
      warningMinutes,
      totalAtRisk: items.length,
      overdueCount,
      byPriority,
      windows,
      items
    };
  }

  async getSlaActionQueue(limit = 8, warningMinutes = 120, scope?: { clientId: string }) {
    const risk = await this.getTicketsAtRisk(limit, warningMinutes, scope);
    const actions = risk.items.map((item) => {
      let actionType: "ASSIGN" | "ESCALATE" | "FOLLOW_UP";
      let reason: string;
      if (item.riskLevel === "OVERDUE") {
        actionType = "ESCALATE";
        reason = "SLA depassee: escalade immediate recommandee.";
      } else if (!item.assignedEngineerId) {
        actionType = "ASSIGN";
        reason = "Ticket non assigne proche de l echeance SLA.";
      } else {
        actionType = "FOLLOW_UP";
        reason = "Ticket assigne proche de l echeance: suivi client/ingenieur.";
      }
      const baseByPriority: Record<ContractPriority, number> = { P1: 30, P2: 20, P3: 10 };
      const riskBoost = item.riskLevel === "OVERDUE" ? 50 : 25;
      const actionBoost = actionType === "ESCALATE" ? 20 : actionType === "ASSIGN" ? 10 : 0;
      const overdueMinutes = item.remainingMinutes < 0 ? Math.min(Math.abs(item.remainingMinutes), 240) : 0;
      const timePenalty = item.remainingMinutes > 0 ? Math.max(0, 20 - Math.floor(item.remainingMinutes / 10)) : 0;
      const priorityScore = baseByPriority[item.contractPriority] + riskBoost + actionBoost + overdueMinutes + timePenalty;
      return {
        ticketId: item.id,
        title: item.title,
        contractPriority: item.contractPriority,
        status: item.status,
        riskLevel: item.riskLevel,
        remainingMinutes: item.remainingMinutes,
        actionType,
        reason,
        priorityScore
      };
    }).sort((a, b) => b.priorityScore - a.priorityScore);

    return {
      generatedAt: risk.generatedAt,
      warningMinutes: risk.warningMinutes,
      total: actions.length,
      summary: {
        assign: actions.filter((a) => a.actionType === "ASSIGN").length,
        escalate: actions.filter((a) => a.actionType === "ESCALATE").length,
        followUp: actions.filter((a) => a.actionType === "FOLLOW_UP").length
      },
      actions
    };
  }

  private escapeCsv(value: string | number | null | undefined): string {
    if (value === null || value === undefined) {
      return '""';
    }
    const s = String(value);
    return `"${s.replace(/"/g, '""')}"`;
  }

  async exportTicketsCsv(): Promise<string> {
    const rows = await this.prisma.ticket.findMany({
      orderBy: { createdAt: "desc" },
      take: 10_000,
      include: { client: { select: { name: true, email: true } } }
    });
    const header = ["id", "title", "status", "priority", "createdAt", "updatedAt", "clientName", "clientEmail"].join(",");
    const lines = rows.map((t) =>
      [
        this.escapeCsv(t.id),
        this.escapeCsv(t.title),
        this.escapeCsv(t.status),
        this.escapeCsv(t.priority),
        this.escapeCsv(t.createdAt.toISOString()),
        this.escapeCsv(t.updatedAt.toISOString()),
        this.escapeCsv(t.client?.name ?? ""),
        this.escapeCsv(t.client?.email ?? "")
      ].join(",")
    );
    return "\uFEFF" + header + "\n" + lines.join("\n");
  }

  async exportContractsCsv(): Promise<string> {
    const rows = await this.prisma.contract.findMany({
      orderBy: { validTo: "desc" },
      take: 10_000,
      include: { client: { select: { name: true, email: true } } }
    });
    const header = ["id", "contractNumber", "validFrom", "validTo", "clientName", "clientEmail"].join(",");
    const lines = rows.map((c) =>
      [
        this.escapeCsv(c.id),
        this.escapeCsv(c.contractNumber),
        this.escapeCsv(c.validFrom.toISOString()),
        this.escapeCsv(c.validTo.toISOString()),
        this.escapeCsv(c.client?.name ?? ""),
        this.escapeCsv(c.client?.email ?? "")
      ].join(",")
    );
    return "\uFEFF" + header + "\n" + lines.join("\n");
  }

  async exportMaintenanceCsv(): Promise<string> {
    const rows = await this.prisma.maintenance.findMany({
      orderBy: { scheduledAt: "desc" },
      take: 10_000
    });
    const header = ["id", "type", "status", "scheduledAt", "performedAt", "clientId", "equipmentId"].join(",");
    const lines = rows.map((m) =>
      [
        this.escapeCsv(m.id),
        this.escapeCsv(m.type),
        this.escapeCsv(m.status),
        this.escapeCsv(m.scheduledAt.toISOString()),
        this.escapeCsv(m.performedAt?.toISOString() ?? ""),
        this.escapeCsv(m.clientId),
        this.escapeCsv(m.equipmentId ?? "")
      ].join(",")
    );
    return "\uFEFF" + header + "\n" + lines.join("\n");
  }

  async exportSummaryJson() {
    const [tickets, contracts, maintenance, kpi] = await Promise.all([
      this.getTicketsReport(),
      this.getContractsReport(),
      this.getMaintenanceReport(),
      this.getSlaKpiReport()
    ]);
    return {
      generatedAt: new Date().toISOString(),
      tickets,
      contracts,
      maintenance,
      kpi
    };
  }

  async exportKpiCsv(periodDays = 30, contractPriority?: ContractPriority): Promise<string> {
    const kpi = await this.getSlaKpiReport(periodDays, contractPriority);
    const rows: Array<[string, string | number]> = [
      ["periodDays", kpi.periodDays],
      ["contractPriority", kpi.contractPriority ?? "ALL"],
      ["generatedAt", kpi.generatedAt],
      ["totalTickets", kpi.scope.totalTickets],
      ["ackedTickets", kpi.scope.ackedTickets],
      ["resolvedTickets", kpi.scope.resolvedTickets],
      ["gtiEligibleTickets", kpi.scope.gtiEligibleTickets],
      ["slaEligibleTickets", kpi.scope.slaEligibleTickets],
      ["mttaMinutes", kpi.averages.mttaMinutes],
      ["mttrMinutes", kpi.averages.mttrMinutes],
      ["gtiRate", kpi.compliance.gtiRate],
      ["slaRate", kpi.compliance.slaRate],
      ["gtiCompliantCount", kpi.compliance.gtiCompliantCount],
      ["slaCompliantCount", kpi.compliance.slaCompliantCount],
      ["ticketsP1", kpi.byContractPriority.P1 ?? 0],
      ["ticketsP2", kpi.byContractPriority.P2 ?? 0],
      ["ticketsP3", kpi.byContractPriority.P3 ?? 0]
    ];

    const header = ["metric", "value"].join(",");
    const lines = rows.map(([metric, value]) => [this.escapeCsv(metric), this.escapeCsv(value)].join(","));
    return "\uFEFF" + header + "\n" + lines.join("\n");
  }

  async getSlaByClientReport(periodDays = 30, contractPriority?: ContractPriority, scope?: { clientId: string }) {
    const now = new Date();
    const periodStart = new Date(now);
    periodStart.setDate(periodStart.getDate() - periodDays);

    const tickets = await this.prisma.ticket.findMany({
      where: {
        createdAt: { gte: periodStart },
        ...(contractPriority ? { contractPriority } : {}),
        ...(scope?.clientId ? { clientId: scope.clientId } : {})
      },
      select: {
        title: true,
        status: true,
        createdAt: true,
        contractPriority: true,
        gtiDueAt: true,
        slaDueAt: true,
        ackAt: true,
        resolvedAt: true,
        client: {
          select: {
            id: true,
            name: true,
            contracts: {
              select: {
                contractNumber: true,
                validTo: true
              },
              orderBy: { validTo: "asc" }
            }
          }
        }
      }
    });

    const byClient = new Map<
      string,
      {
        clientId: string;
        clientName: string;
        totalTickets: number;
        mttaSource: number[];
        mttrSource: number[];
        gtiEligible: number;
        gtiCompliant: number;
        slaEligible: number;
        slaCompliant: number;
        overdueOpenTickets: number;
        activeContracts: number;
        totalContracts: number;
        nextContractEnd: string | null;
        contractNumbers: string[];
        recurringIncidentHits: number;
        recurringIncidentKeys: Set<string>;
      }
    >();

    const recurringMap = new Map<string, { title: string; count: number; clientNames: Set<string> }>();
    const ticketsByWeek = new Map<string, Array<{ normalized: string; title: string }>>();

    for (const ticket of tickets) {
      const clientId = ticket.client.id;
      const existing = byClient.get(clientId) ?? {
        clientId,
        clientName: ticket.client.name,
        totalTickets: 0,
        mttaSource: [],
        mttrSource: [],
        gtiEligible: 0,
        gtiCompliant: 0,
        slaEligible: 0,
        slaCompliant: 0,
        overdueOpenTickets: 0,
        activeContracts: ticket.client.contracts.filter((contract) => contract.validTo >= now).length,
        totalContracts: ticket.client.contracts.length,
        nextContractEnd:
          ticket.client.contracts.find((contract) => contract.validTo >= now)?.validTo.toISOString() ?? null,
        contractNumbers: ticket.client.contracts.map((contract) => contract.contractNumber),
        recurringIncidentHits: 0,
        recurringIncidentKeys: new Set<string>()
      };

      existing.totalTickets += 1;
      if (ticket.ackAt) {
        existing.mttaSource.push((ticket.ackAt.getTime() - ticket.createdAt.getTime()) / 60000);
      }
      if (ticket.resolvedAt) {
        existing.mttrSource.push((ticket.resolvedAt.getTime() - ticket.createdAt.getTime()) / 60000);
      }
      if (ticket.gtiDueAt && ticket.ackAt) {
        existing.gtiEligible += 1;
        if (ticket.ackAt.getTime() <= ticket.gtiDueAt.getTime()) {
          existing.gtiCompliant += 1;
        }
      }
      if (ticket.slaDueAt && ticket.resolvedAt) {
        existing.slaEligible += 1;
        if (ticket.resolvedAt.getTime() <= ticket.slaDueAt.getTime()) {
          existing.slaCompliant += 1;
        }
      }
      if (ticket.slaDueAt && !ticket.resolvedAt && ticket.slaDueAt.getTime() < now.getTime()) {
        existing.overdueOpenTickets += 1;
      }

      byClient.set(clientId, existing);

      const normalized = this.normalizeIncidentTitle(ticket.title);
      if (normalized) {
        const recurring = recurringMap.get(normalized) ?? {
          title: ticket.title.trim(),
          count: 0,
          clientNames: new Set<string>()
        };
        recurring.count += 1;
        recurring.clientNames.add(ticket.client.name);
        recurringMap.set(normalized, recurring);

        const weekKey = this.toWeekKey(ticket.createdAt);
        const weekRows = ticketsByWeek.get(weekKey) ?? [];
        weekRows.push({ normalized, title: ticket.title.trim() });
        ticketsByWeek.set(weekKey, weekRows);

        existing.recurringIncidentHits += 1;
        existing.recurringIncidentKeys.add(normalized);
      }
    }

    const recurringKeys = new Set(
      Array.from(recurringMap.entries())
        .filter(([, item]) => item.count > 1)
        .map(([key]) => key)
    );

    const clients = Array.from(byClient.values())
      .map((row) => {
        const recurringIncidentCount = Array.from(row.recurringIncidentKeys.values()).filter((key) =>
          recurringKeys.has(key)
        ).length;
        const mttaMinutes =
          row.mttaSource.length === 0
            ? 0
            : Number((row.mttaSource.reduce((sum, val) => sum + val, 0) / row.mttaSource.length).toFixed(2));
        const mttrMinutes =
          row.mttrSource.length === 0
            ? 0
            : Number((row.mttrSource.reduce((sum, val) => sum + val, 0) / row.mttrSource.length).toFixed(2));
        const gtiRate = row.gtiEligible === 0 ? 0 : Number(((row.gtiCompliant / row.gtiEligible) * 100).toFixed(2));
        const slaRate = row.slaEligible === 0 ? 0 : Number(((row.slaCompliant / row.slaEligible) * 100).toFixed(2));
        const riskScore =
          row.overdueOpenTickets * 40 +
          Math.max(0, 100 - slaRate) * 0.5 +
          Math.max(0, 100 - gtiRate) * 0.3 +
          row.totalTickets * 1.5 +
          recurringIncidentCount * 8;
        const riskLevel: "CRITICAL" | "WARNING" | "OK" =
          riskScore >= 90 ? "CRITICAL" : riskScore >= 45 ? "WARNING" : "OK";

        return {
          clientId: row.clientId,
          clientName: row.clientName,
          totalTickets: row.totalTickets,
          activeContracts: row.activeContracts,
          totalContracts: row.totalContracts,
          nextContractEnd: row.nextContractEnd,
          contractNumbers: row.contractNumbers,
          overdueOpenTickets: row.overdueOpenTickets,
          mttaMinutes,
          mttrMinutes,
          gtiRate,
          slaRate,
          recurringIncidentCount,
          riskScore: Number(riskScore.toFixed(2)),
          riskLevel
        };
      })
      .sort((a, b) => b.riskScore - a.riskScore);

    const topRecurringIncidents = Array.from(recurringMap.values())
      .filter((item) => item.count > 1)
      .sort((a, b) => b.count - a.count)
      .slice(0, 10)
      .map((item) => ({
        title: item.title,
        count: item.count,
        clients: Array.from(item.clientNames.values()).sort()
      }));

    const recurringTrends = Array.from(ticketsByWeek.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([weekKey, weekRows]) => {
        const recurringInWeek = weekRows.filter((row) => recurringKeys.has(row.normalized));
        const uniqueTitles = Array.from(new Set(recurringInWeek.map((row) => row.title)));
        return {
          week: weekKey,
          label: this.formatDayKeyFrDdMm(weekKey),
          recurringCount: recurringInWeek.length,
          uniqueRecurringTitles: uniqueTitles.length
        };
      });

    return {
      generatedAt: now.toISOString(),
      periodDays,
      contractPriority: contractPriority ?? null,
      totalClients: clients.length,
      totalTickets: tickets.length,
      clients,
      topRecurringIncidents,
      recurringTrends
    };
  }

  async exportManagementCsv(periodDays = 30, contractPriority?: ContractPriority): Promise<string> {
    const report = await this.getSlaByClientReport(periodDays, contractPriority);
    const header = [
      "clientId",
      "clientName",
      "totalTickets",
      "activeContracts",
      "totalContracts",
      "nextContractEnd",
      "overdueOpenTickets",
      "mttaMinutes",
      "mttrMinutes",
      "gtiRate",
      "slaRate",
      "recurringIncidentCount",
      "riskScore",
      "riskLevel",
      "contractNumbers"
    ].join(",");
    const clientLines = report.clients.map((row) =>
      [
        this.escapeCsv(row.clientId),
        this.escapeCsv(row.clientName),
        this.escapeCsv(row.totalTickets),
        this.escapeCsv(row.activeContracts),
        this.escapeCsv(row.totalContracts),
        this.escapeCsv(row.nextContractEnd ?? ""),
        this.escapeCsv(row.overdueOpenTickets),
        this.escapeCsv(row.mttaMinutes),
        this.escapeCsv(row.mttrMinutes),
        this.escapeCsv(row.gtiRate),
        this.escapeCsv(row.slaRate),
        this.escapeCsv(row.recurringIncidentCount),
        this.escapeCsv(row.riskScore),
        this.escapeCsv(row.riskLevel),
        this.escapeCsv(row.contractNumbers.join(" | "))
      ].join(",")
    );

    const recurringHeader = ["incidentTitle", "occurrences", "clients"].join(",");
    const recurringLines = report.topRecurringIncidents.map((row) =>
      [this.escapeCsv(row.title), this.escapeCsv(row.count), this.escapeCsv(row.clients.join(" | "))].join(",")
    );
    const trendHeader = ["weekStart", "recurringCount", "uniqueRecurringTitles"].join(",");
    const trendLines = report.recurringTrends.map((row) =>
      [this.escapeCsv(row.week), this.escapeCsv(row.recurringCount), this.escapeCsv(row.uniqueRecurringTitles)].join(",")
    );

    return (
      "\uFEFF" +
      header +
      "\n" +
      clientLines.join("\n") +
      "\n\n" +
      recurringHeader +
      "\n" +
      recurringLines.join("\n") +
      "\n\n" +
      trendHeader +
      "\n" +
      trendLines.join("\n")
    );
  }
}
