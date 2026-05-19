import Link from "next/link";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import {
  getMe,
  getCatalogEngineersWithToken,
  getTicketsAtRiskWithToken,
  getSlaActionQueueWithToken,
  getSlaByClientReportWithToken,
  getRoleDashboardsWithToken,
  getSlaKpiReportWithToken,
  getTicketsWithToken,
  updateKpiTargetsWithToken
} from "../../lib/api";
import {
  AuthUser,
  contractPriorities,
  ContractPriority,
  DashboardRole,
  dashboardRoles,
  EngineerOption,
  RoleDashboards,
  SlaKpiReport,
  SlaActionQueueReport,
  SlaRiskReport,
  SlaByClientReport,
  Ticket,
  UserRole
} from "../../lib/ticket-types";
import { RiskTicketActions } from "../../components/risk-ticket-actions";
import { DashboardAutoRefresh } from "../../components/dashboard-auto-refresh";
import { UPSILON_SITE_URL } from "../../lib/upsilon-site";

/** Intl avec fuseau fixe : meme rendu Node (SSR) et navigateur, evite les erreurs d'hydratation. */
const dashboardDateFr = new Intl.DateTimeFormat("fr-FR", {
  timeZone: "Europe/Paris",
  day: "2-digit",
  month: "2-digit",
  year: "numeric"
});

const dashboardDateTimeFr = new Intl.DateTimeFormat("fr-FR", {
  timeZone: "Europe/Paris",
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hour12: false
});

export const dynamic = "force-dynamic";

type DashboardPageProps = {
  searchParams?:
    | {
        role?: string;
        days?: string;
        contractPriority?: string;
        targetGti?: string;
        targetSla?: string;
        warningMinutes?: string;
        saveTargets?: string;
        actionType?: string;
        topRiskN?: string;
        riskLevel?: string;
        clientSort?: string;
      }
    | Promise<{
        role?: string;
        days?: string;
        contractPriority?: string;
        targetGti?: string;
        targetSla?: string;
        warningMinutes?: string;
        saveTargets?: string;
        actionType?: string;
        topRiskN?: string;
        riskLevel?: string;
        clientSort?: string;
      }>;
};

function isRole(value: string | undefined): value is DashboardRole {
  return Boolean(value && dashboardRoles.includes(value as DashboardRole));
}

function isContractPriority(value: string | undefined): value is ContractPriority {
  return Boolean(value && contractPriorities.includes(value as ContractPriority));
}

type ComplianceStatus = "ok" | "warning" | "critical";
const fallbackTargetsByPriority: Record<ContractPriority, { gti: number; sla: number }> = {
  P1: { gti: 95, sla: 95 },
  P2: { gti: 90, sla: 90 },
  P3: { gti: 85, sla: 85 }
};

function getComplianceStatus(rate: number, target: number): ComplianceStatus {
  if (rate >= target) return "ok";
  if (rate >= target - 10) return "warning";
  return "critical";
}

function getComplianceLabel(status: ComplianceStatus): string {
  if (status === "ok") return "OK";
  if (status === "warning") return "Vigilance";
  return "Critique";
}

const quickLinks = [
  { href: "/dashboard", label: "Dashboard", active: true },
  { href: "/tickets", label: "Tickets", active: false },
  { href: "/admin/users", label: "Users", active: false },
  { href: "/maintenance", label: "Maintenance", active: false }
];

export default async function DashboardPage({ searchParams }: DashboardPageProps) {
  const params =
    searchParams &&
    typeof (searchParams as Promise<{
      role?: string;
      days?: string;
      contractPriority?: string;
      targetGti?: string;
      targetSla?: string;
      warningMinutes?: string;
      saveTargets?: string;
      actionType?: string;
      topRiskN?: string;
      riskLevel?: string;
      clientSort?: string;
    }>).then ===
      "function"
      ? await (searchParams as Promise<{
          role?: string;
          days?: string;
          contractPriority?: string;
          targetGti?: string;
          targetSla?: string;
          warningMinutes?: string;
          saveTargets?: string;
          actionType?: string;
          topRiskN?: string;
          riskLevel?: string;
          clientSort?: string;
        }>)
      : (searchParams as {
          role?: string;
          days?: string;
          contractPriority?: string;
          targetGti?: string;
          targetSla?: string;
          warningMinutes?: string;
          saveTargets?: string;
          actionType?: string;
          topRiskN?: string;
          riskLevel?: string;
          clientSort?: string;
        } | undefined);
  const cookieStore = await cookies();
  const accessToken = cookieStore.get("tf_access_token")?.value;
  if (!accessToken) {
    redirect("/login");
  }

  let currentUserRole: UserRole = "SUPER_ADMIN";
  let currentUser: AuthUser | null = null;
  const parsedDays = Number.parseInt(params?.days ?? "30", 10);
  const selectedDays = Number.isNaN(parsedDays) || parsedDays <= 0 ? 30 : Math.min(parsedDays, 365);
  const parsedTargetGti = Number.parseInt(params?.targetGti ?? "90", 10);
  const parsedTargetSla = Number.parseInt(params?.targetSla ?? "90", 10);
  const parsedWarningMinutes = Number.parseInt(params?.warningMinutes ?? "120", 10);
  const targetGti = Number.isNaN(parsedTargetGti) ? 90 : Math.min(Math.max(parsedTargetGti, 50), 100);
  const targetSla = Number.isNaN(parsedTargetSla) ? 90 : Math.min(Math.max(parsedTargetSla, 50), 100);
  const warningMinutes = Number.isNaN(parsedWarningMinutes)
    ? 120
    : Math.min(Math.max(parsedWarningMinutes, 5), 1440);
  const topRiskNParam = params?.topRiskN?.toUpperCase();
  const parsedTopRiskN = Number.parseInt(params?.topRiskN ?? "5", 10);
  const topRiskN: 3 | 5 | 10 | "ALL" =
    topRiskNParam === "ALL" ? "ALL" : parsedTopRiskN === 3 || parsedTopRiskN === 10 ? parsedTopRiskN : 5;
  const selectedRiskLevel =
    params?.riskLevel === "CRITICAL" || params?.riskLevel === "WARNING" || params?.riskLevel === "OK"
      ? params.riskLevel
      : "ALL";
  const selectedClientSort =
    params?.clientSort === "sla_asc" ||
    params?.clientSort === "tickets_desc" ||
    params?.clientSort === "name_asc" ||
    params?.clientSort === "risk_desc"
      ? params.clientSort
      : "risk_desc";
  const selectedContractPriority: ContractPriority | undefined = isContractPriority(params?.contractPriority)
    ? params?.contractPriority
    : undefined;
  const selectedActionType =
    params?.actionType === "ESCALATE" || params?.actionType === "ASSIGN" || params?.actionType === "FOLLOW_UP"
      ? params.actionType
      : "ALL";
  const kpiQuery = new URLSearchParams({
    days: String(selectedDays),
    targetGti: String(targetGti),
    targetSla: String(targetSla),
    warningMinutes: String(warningMinutes),
    actionType: selectedActionType,
    topRiskN: topRiskN === "ALL" ? "ALL" : String(topRiskN),
    riskLevel: selectedRiskLevel,
    clientSort: selectedClientSort,
    ...(selectedContractPriority ? { contractPriority: selectedContractPriority } : {})
  }).toString();

  let dashboards: RoleDashboards | null = null;
  let kpi: SlaKpiReport | null = null;
  let slaRisk: SlaRiskReport | null = null;
  let actionQueue: SlaActionQueueReport | null = null;
  let byClientReport: SlaByClientReport | null = null;
  let loadError: string | null = null;
  let saveTargetsMessage: { type: "success" | "error"; text: string } | null = null;
  const shouldSaveTargets = params?.saveTargets === "1";

  try {
    const me = await getMe(accessToken);
    currentUser = me;
    currentUserRole = me.role;
    if (shouldSaveTargets) {
      if (me.role === "SUPER_ADMIN") {
        try {
          await updateKpiTargetsWithToken(accessToken, {
            gti: targetGti,
            sla: targetSla,
            byPriority: fallbackTargetsByPriority
          });
          saveTargetsMessage = { type: "success", text: "Objectifs KPI enregistres." };
        } catch (error) {
          saveTargetsMessage = {
            type: "error",
            text: error instanceof Error ? error.message : "Echec lors de l'enregistrement des objectifs."
          };
        }
      } else {
        saveTargetsMessage = {
          type: "error",
          text: "Seul le role SUPER_ADMIN peut enregistrer les objectifs KPI."
        };
      }
    }
    const [dashboardsRes, kpiRes] = await Promise.all([
      getRoleDashboardsWithToken(accessToken),
      getSlaKpiReportWithToken(accessToken, selectedDays, selectedContractPriority)
    ]);
    dashboards = dashboardsRes;
    kpi = kpiRes;
    try {
      slaRisk = await getTicketsAtRiskWithToken(accessToken, 8, warningMinutes);
    } catch {
      slaRisk = null;
    }
    try {
      actionQueue = await getSlaActionQueueWithToken(accessToken, 6, warningMinutes);
    } catch {
      actionQueue = null;
    }
    try {
      byClientReport = await getSlaByClientReportWithToken(accessToken, selectedDays, selectedContractPriority);
    } catch {
      byClientReport = null;
    }
  } catch (error) {
    loadError =
      error instanceof Error
        ? error.message
        : "Le dashboard est temporairement indisponible, veuillez reessayer.";
  }

  if (!dashboards) {
    return (
      <main className="container">
        <div className="page-header">
          <div>
            <h1>Dashboard global</h1>
            <p>Reporting par role selon le cahier des charges.</p>
          </div>
          <Link className="button ghost" href="/">
            Retour accueil
          </Link>
        </div>
        <section className="card">
          <p className="error">
            {loadError ?? "Le dashboard est temporairement indisponible, veuillez reessayer."}
          </p>
        </section>
      </main>
    );
  }

  const selectedRole: DashboardRole =
    currentUserRole === "SUPER_ADMIN"
      ? isRole(params?.role)
        ? params.role
        : "SUPER_ADMIN"
      : (currentUserRole as DashboardRole);

  const selected = dashboards[selectedRole];
  const metrics = selected.metrics.slice(0, 4);
  const roleTabs =
    currentUserRole === "SUPER_ADMIN"
      ? dashboardRoles
      : ([currentUserRole] as DashboardRole[]);

  let recentTickets: Ticket[] = [];
  let engineers: EngineerOption[] = [];
  try {
    const all = await getTicketsWithToken(accessToken);
    recentTickets = all.slice(0, 10);
  } catch {
    recentTickets = [];
  }
  try {
    engineers = await getCatalogEngineersWithToken(accessToken);
  } catch {
    engineers = [];
  }
  const trendForChart = kpi?.trends.slice(-10) ?? [];
  const maxMttr = Math.max(1, ...trendForChart.map((point) => point.mttrMinutes));
  const latestTrend = trendForChart.at(-1);
  const complianceTrend = trendForChart.map((point) => ({
    ...point,
    complianceAvg: Number(((point.gtiRate + point.slaRate) / 2).toFixed(2))
  }));
  const effectiveTargetGti = params?.targetGti ? targetGti : (kpi?.targets.gti ?? targetGti);
  const effectiveTargetSla = params?.targetSla ? targetSla : (kpi?.targets.sla ?? targetSla);
  const effectiveTargetsByPriority = kpi?.targetsByPriority ?? fallbackTargetsByPriority;
  const gtiStatus = kpi ? getComplianceStatus(kpi.compliance.gtiRate, effectiveTargetGti) : "warning";
  const slaStatus = kpi ? getComplianceStatus(kpi.compliance.slaRate, effectiveTargetSla) : "warning";
  const filteredActionItems =
    !actionQueue || selectedActionType === "ALL"
      ? actionQueue?.actions ?? []
      : actionQueue.actions.filter((entry) => entry.actionType === selectedActionType);
  const hasEscalateInQueue = (actionQueue?.actions ?? []).some((entry) => entry.actionType === "ESCALATE");
  const escalateCount = (actionQueue?.actions ?? []).filter((entry) => entry.actionType === "ESCALATE").length;
  const nextActionTicketId = filteredActionItems.length > 0 ? filteredActionItems[0].ticketId : null;
  const nextOverdueTicketId =
    actionQueue?.actions.find((entry) => entry.riskLevel === "OVERDUE" || entry.actionType === "ESCALATE")
      ?.ticketId ?? null;
  const escalateQuery = new URLSearchParams({
    role: selectedRole,
    days: String(selectedDays),
    targetGti: String(targetGti),
    targetSla: String(targetSla),
    warningMinutes: String(warningMinutes),
    actionType: "ESCALATE",
    topRiskN: topRiskN === "ALL" ? "ALL" : String(topRiskN),
    riskLevel: selectedRiskLevel,
    clientSort: selectedClientSort,
    ...(selectedContractPriority ? { contractPriority: selectedContractPriority } : {})
  }).toString();
  const managementResetQuery = new URLSearchParams({
    role: selectedRole,
    days: String(selectedDays),
    targetGti: String(targetGti),
    targetSla: String(targetSla),
    warningMinutes: String(warningMinutes),
    actionType: selectedActionType,
    topRiskN: "5",
    riskLevel: "ALL",
    clientSort: "risk_desc"
  }).toString();
  const filteredManagementClients =
    !byClientReport || selectedRiskLevel === "ALL"
      ? byClientReport?.clients ?? []
      : byClientReport.clients.filter((row) => row.riskLevel === selectedRiskLevel);
  const managementClients = [...filteredManagementClients].sort((a, b) => {
    if (selectedClientSort === "sla_asc") return a.slaRate - b.slaRate;
    if (selectedClientSort === "tickets_desc") return b.totalTickets - a.totalTickets;
    if (selectedClientSort === "name_asc") return a.clientName.localeCompare(b.clientName);
    return b.riskScore - a.riskScore;
  });
  const criticalClientsCount = managementClients.filter((row) => row.riskLevel === "CRITICAL").length;
  const warningClientsCount = managementClients.filter((row) => row.riskLevel === "WARNING").length;
  const averageRiskScore =
    managementClients.length === 0
      ? 0
      : Number(
          (
            managementClients.reduce((sum, row) => sum + row.riskScore, 0) / managementClients.length
          ).toFixed(2)
        );
  const recurringTrendDelta =
    !byClientReport || byClientReport.recurringTrends.length < 2
      ? 0
      : byClientReport.recurringTrends.at(-1)!.recurringCount -
        byClientReport.recurringTrends.at(-2)!.recurringCount;
  const managementRiskLevel: "critical" | "warning" | "ok" =
    criticalClientsCount > 0 || averageRiskScore >= 90
      ? "critical"
      : warningClientsCount > 0 || averageRiskScore >= 45
        ? "warning"
        : "ok";
  const recurringTrendSeries = byClientReport?.recurringTrends.slice(-8) ?? [];
  const recurringTrendMax = Math.max(1, ...recurringTrendSeries.map((point) => point.recurringCount));
  const recurringSparklinePoints =
    recurringTrendSeries.length <= 1
      ? ""
      : recurringTrendSeries
          .map((point, index) => {
            const x = (index / (recurringTrendSeries.length - 1)) * 100;
            const y = 30 - (point.recurringCount / recurringTrendMax) * 30;
            return `${x},${Number(y.toFixed(2))}`;
          })
          .join(" ");
  const recurringSparklineDots =
    recurringTrendSeries.length <= 1
      ? []
      : recurringTrendSeries.map((point, index) => {
          const x = (index / (recurringTrendSeries.length - 1)) * 100;
          const y = 30 - (point.recurringCount / recurringTrendMax) * 30;
          return {
            x: Number(x.toFixed(2)),
            y: Number(y.toFixed(2)),
            label: point.label,
            recurringCount: point.recurringCount,
            uniqueRecurringTitles: point.uniqueRecurringTitles
          };
        });
  const topRiskClient = managementClients[0] ?? null;
  const managementTrendLabel =
    recurringTrendDelta > 0 ? "en hausse" : recurringTrendDelta < 0 ? "en baisse" : "stable";
  const topRiskClientUrgentTicket = topRiskClient
    ? (slaRisk?.items
        .filter((item) => item.clientName === topRiskClient.clientName)
        .sort((a, b) => a.remainingMinutes - b.remainingMinutes)[0] ?? null)
    : null;
  const topRiskClientTicketsHref = topRiskClient
    ? `/tickets?${new URLSearchParams({
        clientId: topRiskClient.clientId,
        q: topRiskClient.clientName,
        atRisk: "1",
        sort: "sla_urgency"
      }).toString()}`
    : null;
  const managementInsight = topRiskClient
    ? `${criticalClientsCount} client(s) critique(s), principal risque: ${topRiskClient.clientName} (score ${topRiskClient.riskScore}), tendance incidents ${managementTrendLabel}.`
    : "Aucune donnee client exploitable sur cette periode.";

  return (
    <main className="ticket-dashboard">
      <aside className="ticket-sidebar">
        <div className="ticket-brand">
          <Link
            href={UPSILON_SITE_URL}
            target="_blank"
            rel="noopener noreferrer"
            prefetch={false}
            aria-label="Upsilon Business Solutions — site web"
          >
            <img src="/upsilon-logo.png" alt="Upsilon Business Solutions" className="ticket-brand-logo" />
          </Link>
        </div>
        <p className="ticket-menu-title">Menu</p>
        <nav className="ticket-nav">
          {quickLinks.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className={`ticket-nav-link ${item.active ? "active" : ""}`}
              aria-current={item.active ? "page" : undefined}
            >
              <span className="ticket-nav-icon" aria-hidden="true">
                {item.label === "Dashboard" ? (
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none">
                    <path
                      d="M4 13.2c0-.46.2-.9.54-1.2l6.6-5.8a1.6 1.6 0 0 1 2.12 0l6.6 5.8c.34.3.54.74.54 1.2V19a2 2 0 0 1-2 2h-4.8a.8.8 0 0 1-.8-.8v-4.4a1 1 0 0 0-1-1H11a1 1 0 0 0-1 1v4.4c0 .44-.36.8-.8.8H6a2 2 0 0 1-2-2v-5.8Z"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinejoin="round"
                    />
                  </svg>
                ) : null}
                {item.label === "Tickets" ? (
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none">
                    <path
                      d="M4 7a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v2a2 2 0 0 0 0 4v2a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-2a2 2 0 0 0 0-4V7Z"
                      stroke="currentColor"
                      strokeWidth="2"
                    />
                    <path d="M9 9h6M9 15h6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
                  </svg>
                ) : null}
                {item.label === "Users" ? (
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none">
                    <path
                      d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinejoin="round"
                    />
                    <path
                      d="M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8Z"
                      stroke="currentColor"
                      strokeWidth="2"
                    />
                    <path
                      d="M22 21v-2a4 4 0 0 0-3-3.87"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinejoin="round"
                    />
                    <path
                      d="M16 3.13a4 4 0 0 1 0 7.75"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinejoin="round"
                    />
                  </svg>
                ) : null}
                {item.label === "Maintenance" ? (
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none">
                    <path
                      d="M14.7 6.3a1 1 0 0 1 1.4 0l1.6 1.6a1 1 0 0 1 0 1.4l-1 1 1.8 1.8a2 2 0 0 1 0 2.82l-3.18 3.18a2 2 0 0 1-2.82 0l-1.8-1.8-1 1a1 1 0 0 1-1.4 0l-1.6-1.6a1 1 0 0 1 0-1.4l1-1-1.8-1.8a2 2 0 0 1 0-2.82l3.18-3.18a2 2 0 0 1 2.82 0l1.8 1.8 1-1Z"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinejoin="round"
                    />
                    <path
                      d="m9.7 14.3 4.6-4.6"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                    />
                  </svg>
                ) : null}
              </span>
              {item.label}
            </Link>
          ))}
        </nav>
        <Link href="/tickets" className="ticket-export-btn">
          Export Data
        </Link>
      </aside>

      <section className="ticket-main">
        <DashboardAutoRefresh intervalMs={60000} enabled />
        {actionQueue && actionQueue.summary.escalate > 0 ? (
          <section
            className="card"
            style={{
              marginBottom: 12,
              borderColor: "rgba(248, 113, 113, 0.45)",
              boxShadow: "0 12px 28px rgba(248, 113, 113, 0.12)"
            }}
          >
            <div className="ticket-activity-head">
              <h2 style={{ margin: 0 }}>Alerte SLA critique</h2>
              <span className="kpi-status-pill kpi-status-pill-critical">
                {actionQueue.summary.escalate} ticket(s) a escalader
              </span>
            </div>
            <p className="ticket-dashboard-hint" style={{ marginTop: 8, marginBottom: 10 }}>
              Au moins un ticket a depasse sa fenetre SLA. Traitement immediat recommande.
            </p>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              <Link href={`/dashboard?${escalateQuery}`} className="button secondary">
                Voir escalades
              </Link>
              {nextOverdueTicketId ? (
                <Link href={`/tickets/${nextOverdueTicketId}`} className="button">
                  Traiter urgence
                </Link>
              ) : null}
            </div>
          </section>
        ) : null}

        <div className="ticket-topbar">
          <form className="ticket-search" action="/tickets" method="get" role="search">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
              <path
                d="M11 19a8 8 0 1 1 0-16 8 8 0 0 1 0 16Z"
                stroke="currentColor"
                strokeWidth="2"
              />
              <path d="M21 21l-4.35-4.35" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
            </svg>
            <input
              className="ticket-search-input"
              name="q"
              type="search"
              placeholder="Rechercher des tickets..."
              aria-label="Rechercher des tickets"
              autoComplete="off"
            />
            <button type="submit" className="ticket-search-submit">
              OK
            </button>
          </form>

          <div className="ticket-top-actions">
            <Link href="/notifications" className="ticket-icon-btn" aria-label="Notifications">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                <path
                  d="M18 8a6 6 0 1 0-12 0c0 7-3 7-3 7h18s-3 0-3-7Z"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinejoin="round"
                />
                <path
                  d="M13.73 21a2 2 0 0 1-3.46 0"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                />
              </svg>
            </Link>

            <div className="ticket-user">
              <div className="ticket-avatar" aria-hidden="true" />
              <div className="ticket-user-text">
                <p className="ticket-user-name">{currentUser?.fullName ?? "Utilisateur"}</p>
                <span className="ticket-user-role">{currentUser?.role ?? ""}</span>
              </div>
            </div>
          </div>
        </div>

        {currentUserRole === "SUPER_ADMIN" ? (
          <div className="role-tabs ticket-role-tabs">
            {roleTabs.map((role) => (
              <Link
                key={role}
                href={`/dashboard?role=${role}&${kpiQuery}`}
                className={`role-tab ${selectedRole === role ? "active" : ""}`}
              >
                {role}
              </Link>
            ))}
          </div>
        ) : null}

        <section className="card" style={{ marginBottom: 14 }}>
          <form className="tickets-filter-form" method="get" action="/dashboard">
            <input type="hidden" name="role" value={selectedRole} />
            <input type="hidden" name="topRiskN" value={topRiskN} />
            <input type="hidden" name="riskLevel" value={selectedRiskLevel} />
            <input type="hidden" name="clientSort" value={selectedClientSort} />
            <label className="tickets-filter-field">
              <span className="tickets-filter-label">Periode</span>
              <select name="days" className="tickets-filter-select" defaultValue={String(selectedDays)}>
                <option value="7">7 jours</option>
                <option value="30">30 jours</option>
                <option value="90">90 jours</option>
              </select>
            </label>
            <label className="tickets-filter-field">
              <span className="tickets-filter-label">Priorite contractuelle</span>
              <select
                name="contractPriority"
                className="tickets-filter-select"
                defaultValue={selectedContractPriority ?? ""}
              >
                <option value="">Toutes</option>
                {contractPriorities.map((cp) => (
                  <option key={cp} value={cp}>
                    {cp}
                  </option>
                ))}
              </select>
            </label>
            <label className="tickets-filter-field">
              <span className="tickets-filter-label">Objectif GTI (%)</span>
              <input
                name="targetGti"
                type="number"
                min={50}
                max={100}
                className="tickets-filter-input"
                defaultValue={String(targetGti)}
              />
            </label>
            <label className="tickets-filter-field">
              <span className="tickets-filter-label">Objectif SLA (%)</span>
              <input
                name="targetSla"
                type="number"
                min={50}
                max={100}
                className="tickets-filter-input"
                defaultValue={String(targetSla)}
              />
            </label>
            <label className="tickets-filter-field">
              <span className="tickets-filter-label">Seuil pre-alerte SLA (min)</span>
              <input
                name="warningMinutes"
                type="number"
                min={5}
                max={1440}
                className="tickets-filter-input"
                defaultValue={String(warningMinutes)}
              />
            </label>
            <div className="tickets-filter-actions">
              <button type="submit" className="button">
                Filtrer KPI
              </button>
              <button type="submit" name="saveTargets" value="1" className="button ghost">
                Enregistrer objectifs
              </button>
              <a className="button ghost" href={`/api/reports/export/kpi-csv?${kpiQuery}`} target="_blank" rel="noreferrer">
                Export KPI CSV
              </a>
              <a
                className="button ghost"
                href={`/api/reports/export/management-csv?days=${selectedDays}${
                  selectedContractPriority ? `&contractPriority=${selectedContractPriority}` : ""
                }`}
                target="_blank"
                rel="noreferrer"
              >
                Export Management CSV
              </a>
            </div>
          </form>
          {saveTargetsMessage ? (
            <p
              className={saveTargetsMessage.type === "success" ? "success" : "error"}
              style={{ marginTop: 10, marginBottom: 0 }}
            >
              {saveTargetsMessage.text}
            </p>
          ) : null}
        </section>

        <section className="ticket-metric-grid">
          {metrics.map((metric) => (
            <article key={metric.label} className="ticket-metric-card">
              <div className="ticket-metric-head">
                <span className="ticket-metric-badge" aria-hidden="true" />
                <p className="ticket-metric-label">{metric.label}</p>
              </div>
              <p className="ticket-metric-value">{metric.value}</p>
            </article>
          ))}
        </section>

        {kpi ? (
          <section className="ticket-metric-grid" style={{ marginTop: 14 }}>
            <article className="ticket-metric-card">
              <div className="ticket-metric-head">
                <span className="ticket-metric-badge" aria-hidden="true" />
                <p className="ticket-metric-label">MTTA (min)</p>
              </div>
              <p className="ticket-metric-value">{kpi.averages.mttaMinutes}</p>
            </article>
            <article className="ticket-metric-card">
              <div className="ticket-metric-head">
                <span className="ticket-metric-badge" aria-hidden="true" />
                <p className="ticket-metric-label">MTTR (min)</p>
              </div>
              <p className="ticket-metric-value">{kpi.averages.mttrMinutes}</p>
            </article>
            <article className={`ticket-metric-card ticket-metric-card-${gtiStatus}`}>
              <div className="ticket-metric-head">
                <span className="ticket-metric-badge" aria-hidden="true" />
                <p className="ticket-metric-label">Respect GTI</p>
              </div>
              <p className="ticket-metric-value">{kpi.compliance.gtiRate}%</p>
              <span className={`kpi-status-pill kpi-status-pill-${gtiStatus}`}>
                {getComplianceLabel(gtiStatus)}
              </span>
            </article>
            <article className={`ticket-metric-card ticket-metric-card-${slaStatus}`}>
              <div className="ticket-metric-head">
                <span className="ticket-metric-badge" aria-hidden="true" />
                <p className="ticket-metric-label">Respect SLA</p>
              </div>
              <p className="ticket-metric-value">{kpi.compliance.slaRate}%</p>
              <span className={`kpi-status-pill kpi-status-pill-${slaStatus}`}>
                {getComplianceLabel(slaStatus)}
              </span>
            </article>
          </section>
        ) : null}

        <p className="ticket-dashboard-hint">
          Les KPI sont filtres sur {selectedDays} jours
          {selectedContractPriority ? ` et ${selectedContractPriority}` : ""}. Seuils d alerte: GTI{" "}
          {effectiveTargetGti}% / SLA {effectiveTargetSla}%. Actualisez apres creation/mise a jour.
        </p>

        {kpi ? (
          <section className="card" style={{ marginBottom: 12 }}>
            <h3 style={{ marginTop: 0 }}>Comparatif KPI par priorite contractuelle</h3>
            <p className="ticket-dashboard-hint" style={{ marginTop: 4 }}>
              Objectifs par priorite: P1 ({effectiveTargetsByPriority.P1.gti}%/{effectiveTargetsByPriority.P1.sla}
              %), P2 ({effectiveTargetsByPriority.P2.gti}%/{effectiveTargetsByPriority.P2.sla}%), P3 (
              {effectiveTargetsByPriority.P3.gti}%/{effectiveTargetsByPriority.P3.sla}%).
            </p>
            <div style={{ overflowX: "auto" }}>
              <table className="table">
                <thead>
                  <tr>
                    <th>Priorite</th>
                    <th>Tickets</th>
                    <th>Objectif GTI/SLA</th>
                    <th>MTTA (min)</th>
                    <th>MTTR (min)</th>
                    <th>Respect GTI</th>
                    <th>Respect SLA</th>
                  </tr>
                </thead>
                <tbody>
                  {kpi.byPriorityDetails.map((row) => (
                    <tr key={row.priority}>
                      <td>{row.priority}</td>
                      <td>{row.totalTickets}</td>
                      <td>
                        {effectiveTargetsByPriority[row.priority].gti}% /{" "}
                        {effectiveTargetsByPriority[row.priority].sla}%
                      </td>
                      <td>{row.mttaMinutes}</td>
                      <td>{row.mttrMinutes}</td>
                      <td>
                        <span
                          className={`kpi-status-pill kpi-status-pill-${getComplianceStatus(
                            row.gtiRate,
                            effectiveTargetsByPriority[row.priority].gti
                          )}`}
                        >
                          {row.gtiRate}% -{" "}
                          {getComplianceLabel(
                            getComplianceStatus(row.gtiRate, effectiveTargetsByPriority[row.priority].gti)
                          )}
                        </span>
                      </td>
                      <td>
                        <span
                          className={`kpi-status-pill kpi-status-pill-${getComplianceStatus(
                            row.slaRate,
                            effectiveTargetsByPriority[row.priority].sla
                          )}`}
                        >
                          {row.slaRate}% -{" "}
                          {getComplianceLabel(
                            getComplianceStatus(row.slaRate, effectiveTargetsByPriority[row.priority].sla)
                          )}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        ) : null}

        {byClientReport ? (
          <section className="card" style={{ marginBottom: 12 }}>
            <h3 style={{ marginTop: 0 }}>SLA par client / contrat</h3>
            <p className="ticket-dashboard-hint" style={{ marginTop: 4 }}>
              {managementClients.length} client(s) affiche(s) sur {byClientReport.periodDays} jours (
              {byClientReport.totalTickets} ticket(s))
              {byClientReport.contractPriority ? ` - filtre ${byClientReport.contractPriority}` : ""}.
            </p>
            <p className="ticket-dashboard-hint" style={{ marginTop: 0, marginBottom: 10 }}>
              Insight management: {managementInsight}
            </p>
            {topRiskClientUrgentTicket ? (
              <div style={{ marginBottom: 10, display: "flex", gap: 8, flexWrap: "wrap" }}>
                <Link href={`/tickets/${topRiskClientUrgentTicket.id}`} className="button secondary">
                  Traiter maintenant ({topRiskClientUrgentTicket.clientName})
                </Link>
                {topRiskClientTicketsHref ? (
                  <Link href={topRiskClientTicketsHref} className="button ghost">
                    Voir les tickets du client
                  </Link>
                ) : null}
              </div>
            ) : null}
            <section className="ticket-metric-grid" style={{ marginTop: 10, marginBottom: 10 }}>
              <article className={`ticket-metric-card ticket-metric-card-${managementRiskLevel}`}>
                <div className="ticket-metric-head">
                  <span className="ticket-metric-badge" aria-hidden="true" />
                  <p className="ticket-metric-label">Risque global management</p>
                </div>
                <p className="ticket-metric-value">{averageRiskScore}</p>
                <span className={`kpi-status-pill kpi-status-pill-${managementRiskLevel}`}>
                  {managementRiskLevel === "critical"
                    ? "Critique"
                    : managementRiskLevel === "warning"
                      ? "Vigilance"
                      : "OK"}
                </span>
              </article>
              <article className="ticket-metric-card">
                <div className="ticket-metric-head">
                  <span className="ticket-metric-badge" aria-hidden="true" />
                  <p className="ticket-metric-label">Clients critiques</p>
                </div>
                <p className="ticket-metric-value">{criticalClientsCount}</p>
              </article>
              <article className="ticket-metric-card">
                <div className="ticket-metric-head">
                  <span className="ticket-metric-badge" aria-hidden="true" />
                  <p className="ticket-metric-label">Clients vigilance</p>
                </div>
                <p className="ticket-metric-value">{warningClientsCount}</p>
              </article>
              <article className="ticket-metric-card">
                <div className="ticket-metric-head">
                  <span className="ticket-metric-badge" aria-hidden="true" />
                  <p className="ticket-metric-label">Tendance hebdo incidents</p>
                </div>
                <p className="ticket-metric-value">
                  {recurringTrendDelta > 0 ? `+${recurringTrendDelta}` : recurringTrendDelta}
                </p>
                <span
                  className={`kpi-status-pill kpi-status-pill-${
                    recurringTrendDelta > 0 ? "critical" : recurringTrendDelta < 0 ? "ok" : "warning"
                  }`}
                >
                  {recurringTrendDelta > 0 ? "Hausse" : recurringTrendDelta < 0 ? "Baisse" : "Stable"}
                </span>
                {recurringSparklinePoints ? (
                  <svg
                    viewBox="0 0 100 30"
                    width="100%"
                    height="38"
                    role="img"
                    aria-label="Evolution hebdomadaire des incidents recurrents"
                    style={{ marginTop: 8 }}
                  >
                    <polyline
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      points={recurringSparklinePoints}
                    />
                    {recurringSparklineDots.map((dot) => (
                      <circle key={`${dot.label}-${dot.x}`} cx={dot.x} cy={dot.y} r="1.4" fill="currentColor">
                        <title>{`${dot.label}: ${dot.recurringCount} occurrence(s), ${dot.uniqueRecurringTitles} incident(s)`}</title>
                      </circle>
                    ))}
                  </svg>
                ) : (
                  <p className="ticket-dashboard-hint" style={{ marginTop: 8, marginBottom: 0 }}>
                    Donnees insuffisantes pour le graphique.
                  </p>
                )}
              </article>
            </section>
            <div style={{ overflowX: "auto" }}>
              <table className="table">
                <thead>
                  <tr>
                    <th>Client</th>
                    <th>Tickets</th>
                    <th>Contrats actifs/total</th>
                    <th>SLA depasses</th>
                    <th>Incidents recurrents</th>
                    <th>MTTA</th>
                    <th>MTTR</th>
                    <th>Respect GTI</th>
                    <th>Respect SLA</th>
                    <th>Score risque</th>
                  </tr>
                </thead>
                <tbody>
                  {managementClients.map((row) => (
                    <tr key={row.clientId}>
                      <td>
                        {row.clientName}
                        <div className="ticket-dashboard-hint" style={{ marginTop: 4 }}>
                          {row.nextContractEnd
                            ? `Prochaine echeance: ${dashboardDateFr.format(new Date(row.nextContractEnd))}`
                            : "Aucune echeance active"}
                        </div>
                      </td>
                      <td>{row.totalTickets}</td>
                      <td>
                        {row.activeContracts}/{row.totalContracts}
                      </td>
                      <td>{row.overdueOpenTickets}</td>
                      <td>{row.recurringIncidentCount}</td>
                      <td>{row.mttaMinutes} min</td>
                      <td>{row.mttrMinutes} min</td>
                      <td>{row.gtiRate}%</td>
                      <td>{row.slaRate}%</td>
                      <td>
                        <span
                          className={`kpi-status-pill kpi-status-pill-${
                            row.riskLevel === "CRITICAL"
                              ? "critical"
                              : row.riskLevel === "WARNING"
                                ? "warning"
                                : "ok"
                          }`}
                        >
                          {row.riskScore} -{" "}
                          {row.riskLevel === "CRITICAL"
                            ? "Critique"
                            : row.riskLevel === "WARNING"
                              ? "Vigilance"
                              : "OK"}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div style={{ marginTop: 10 }}>
              <h4 style={{ marginTop: 0, marginBottom: 6 }}>Top clients a risque</h4>
              <form method="get" action="/dashboard" style={{ marginBottom: 8 }}>
                <input type="hidden" name="role" value={selectedRole} />
                <input type="hidden" name="days" value={selectedDays} />
                <input type="hidden" name="targetGti" value={targetGti} />
                <input type="hidden" name="targetSla" value={targetSla} />
                <input type="hidden" name="warningMinutes" value={warningMinutes} />
                <input type="hidden" name="actionType" value={selectedActionType} />
                <input type="hidden" name="clientSort" value={selectedClientSort} />
                {selectedContractPriority ? (
                  <input type="hidden" name="contractPriority" value={selectedContractPriority} />
                ) : null}
                <label className="tickets-filter-field" style={{ maxWidth: 200 }}>
                  <span className="tickets-filter-label">Afficher Top N</span>
                  <select
                    name="topRiskN"
                    className="tickets-filter-select"
                    defaultValue={topRiskN === "ALL" ? "ALL" : String(topRiskN)}
                  >
                    <option value="3">Top 3</option>
                    <option value="5">Top 5</option>
                    <option value="10">Top 10</option>
                    <option value="ALL">Tous</option>
                  </select>
                </label>
                <div className="tickets-filter-actions">
                  <label className="tickets-filter-field" style={{ maxWidth: 220 }}>
                    <span className="tickets-filter-label">Niveau risque client</span>
                    <select name="riskLevel" className="tickets-filter-select" defaultValue={selectedRiskLevel}>
                      <option value="ALL">Tous</option>
                      <option value="CRITICAL">Critique</option>
                      <option value="WARNING">Vigilance</option>
                      <option value="OK">OK</option>
                    </select>
                  </label>
                  <label className="tickets-filter-field" style={{ maxWidth: 220 }}>
                    <span className="tickets-filter-label">Tri clients</span>
                    <select name="clientSort" className="tickets-filter-select" defaultValue={selectedClientSort}>
                      <option value="risk_desc">Risque (desc)</option>
                      <option value="sla_asc">SLA (asc)</option>
                      <option value="tickets_desc">Tickets (desc)</option>
                      <option value="name_asc">Nom (A-Z)</option>
                    </select>
                  </label>
                  <button type="submit" className="button ghost">
                    Appliquer
                  </button>
                  <Link href={`/dashboard?${managementResetQuery}`} className="button ghost">
                    Reinitialiser filtres management
                  </Link>
                </div>
              </form>
              <div className="meta" style={{ marginTop: 0, marginBottom: 0, flexWrap: "wrap" }}>
                {(topRiskN === "ALL" ? managementClients : managementClients.slice(0, topRiskN)).map((row) => (
                  <span
                    key={`risk-${row.clientId}`}
                    className={`kpi-status-pill kpi-status-pill-${
                      row.riskLevel === "CRITICAL"
                        ? "critical"
                        : row.riskLevel === "WARNING"
                          ? "warning"
                          : "ok"
                    }`}
                  >
                    {row.clientName}: {row.riskScore}
                  </span>
                ))}
              </div>
            </div>
            <div style={{ marginTop: 10 }}>
              <h4 style={{ marginTop: 0, marginBottom: 6 }}>Top incidents recurrents</h4>
              {byClientReport.topRecurringIncidents.length === 0 ? (
                <p className="ticket-dashboard-hint" style={{ margin: 0 }}>
                  Aucun incident recurrent detecte sur la periode.
                </p>
              ) : (
                <ul style={{ margin: 0, paddingLeft: 20 }}>
                  {byClientReport.topRecurringIncidents.map((incident) => (
                    <li key={`${incident.title}-${incident.count}`}>
                      {incident.title} - {incident.count} occurrence(s) - {incident.clients.join(", ")}
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <div style={{ marginTop: 10 }}>
              <h4 style={{ marginTop: 0, marginBottom: 6 }}>Tendance hebdo incidents recurrents</h4>
              {byClientReport.recurringTrends.length === 0 ? (
                <p className="ticket-dashboard-hint" style={{ margin: 0 }}>
                  Pas assez de donnees pour afficher une tendance hebdomadaire.
                </p>
              ) : (
                <div className="meta" style={{ marginTop: 0, marginBottom: 0, flexWrap: "wrap" }}>
                  {byClientReport.recurringTrends.map((trend) => (
                    <span key={trend.week} className="meta-item">
                      {trend.label}: {trend.recurringCount} occurrence(s), {trend.uniqueRecurringTitles} incident(s)
                    </span>
                  ))}
                </div>
              )}
            </div>
          </section>
        ) : null}

        <section className="ticket-content-grid">
          <article className="ticket-panel ticket-activity">
            <div className="ticket-activity-head">
              <h2>Plan d action SLA prioritaire</h2>
              <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
                <span className="meta-item">
                  {actionQueue
                    ? `A assigner ${actionQueue.summary.assign} / Escalader ${actionQueue.summary.escalate}`
                    : "Indisponible"}
                </span>
                <span className="kpi-status-pill kpi-status-pill-critical">
                  Escalades disponibles: {escalateCount}
                </span>
                {nextActionTicketId ? (
                  <Link href={`/tickets/${nextActionTicketId}`} className="button">
                    Traiter suivant
                  </Link>
                ) : null}
              </div>
            </div>
            <form method="get" action="/dashboard" style={{ marginBottom: 10 }}>
              <input type="hidden" name="role" value={selectedRole} />
              <input type="hidden" name="days" value={selectedDays} />
              <input type="hidden" name="targetGti" value={targetGti} />
              <input type="hidden" name="targetSla" value={targetSla} />
              <input type="hidden" name="warningMinutes" value={warningMinutes} />
              <input type="hidden" name="topRiskN" value={topRiskN} />
              <input type="hidden" name="riskLevel" value={selectedRiskLevel} />
              <input type="hidden" name="clientSort" value={selectedClientSort} />
              {selectedContractPriority ? (
                <input type="hidden" name="contractPriority" value={selectedContractPriority} />
              ) : null}
              <label className="tickets-filter-field" style={{ maxWidth: 260 }}>
                <span className="tickets-filter-label">Type d action</span>
                <select name="actionType" className="tickets-filter-select" defaultValue={selectedActionType}>
                  <option value="ALL">Toutes</option>
                  <option value="ESCALATE">Escalader</option>
                  <option value="ASSIGN">Assigner</option>
                  <option value="FOLLOW_UP">Suivi</option>
                </select>
              </label>
              <div className="tickets-filter-actions">
                <button type="submit" className="button ghost">
                  Filtrer actions
                </button>
              </div>
            </form>
            <div className="ticket-activity-list">
              {selectedActionType === "ESCALATE" ? (
                <p className="ticket-dashboard-hint" style={{ marginBottom: 8 }}>
                  Filtre actif: escalades uniquement ({escalateCount} trouvee{escalateCount > 1 ? "s" : ""}).
                </p>
              ) : null}
              {!actionQueue || filteredActionItems.length === 0 ? (
                selectedActionType === "ESCALATE" && actionQueue && !hasEscalateInQueue ? (
                  <div>
                    <p className="ticket-activity-empty" style={{ marginBottom: 8 }}>
                      Aucune escalade pour les filtres actuels.
                    </p>
                    <Link href={`/dashboard?${kpiQuery}`} className="button ghost">
                      Reinitialiser le filtre d action
                    </Link>
                  </div>
                ) : (
                  <p className="ticket-activity-empty">Aucune action prioritaire detectee pour le moment.</p>
                )
              ) : (
                filteredActionItems.map((entry) => (
                  <article key={entry.ticketId} className="ticket-activity-item">
                    <p>{entry.title}</p>
                    <span>
                      {entry.contractPriority} — {entry.status} —{" "}
                      {entry.riskLevel === "OVERDUE"
                        ? `retard ${Math.abs(entry.remainingMinutes)} min`
                        : `${entry.remainingMinutes} min restantes`}
                    </span>
                    <span
                      className={`kpi-status-pill kpi-status-pill-${
                        entry.actionType === "ESCALATE"
                          ? "critical"
                          : entry.actionType === "ASSIGN"
                            ? "warning"
                            : "ok"
                      }`}
                    >
                      {entry.actionType === "ESCALATE"
                        ? "Escalader"
                        : entry.actionType === "ASSIGN"
                          ? "Assigner"
                          : "Suivi"}
                    </span>
                    <span className="meta-item">Score priorite: {entry.priorityScore}</span>
                    <span className="ticket-dashboard-hint" style={{ margin: 0 }}>
                      {entry.reason}
                    </span>
                    <RiskTicketActions ticketId={entry.ticketId} accessToken={accessToken} engineers={engineers} />
                  </article>
                ))
              )}
            </div>
          </article>

          <article className="ticket-panel">
            <div className="ticket-panel-header">
              <h2>Tendance MTTR (min)</h2>
              {latestTrend ? (
                <span className="meta-item">
                  Dernier {latestTrend.label} — GTI {latestTrend.gtiRate}% / SLA {latestTrend.slaRate}%
                </span>
              ) : null}
            </div>
            <div
              className="ticket-chart"
              style={
                trendForChart.length > 0
                  ? { gridTemplateColumns: `repeat(${Math.min(trendForChart.length, 10)}, minmax(0, 1fr))` }
                  : undefined
              }
            >
              {trendForChart.length === 0 ? (
                <p className="ticket-activity-empty">Pas assez de donnees pour la tendance sur cette periode.</p>
              ) : (
                trendForChart.map((point) => (
                  <div key={point.day} className="ticket-chart-item">
                    <div className="ticket-chart-track">
                      <div className="ticket-chart-bar" style={{ height: `${(point.mttrMinutes / maxMttr) * 100}%` }} />
                    </div>
                    <span>{point.label}</span>
                  </div>
                ))
              )}
            </div>
            {latestTrend ? (
              <div className="meta" style={{ marginTop: 12 }}>
                <span className="meta-item">Tickets: {latestTrend.totalTickets}</span>
                <span className="meta-item">MTTA: {latestTrend.mttaMinutes} min</span>
                <span className="meta-item">MTTR: {latestTrend.mttrMinutes} min</span>
              </div>
            ) : null}
          </article>

          <article className="ticket-panel">
            <div className="ticket-panel-header">
              <h2>Tendance Conformite GTI/SLA (%)</h2>
              {latestTrend ? (
                <span className="meta-item">Moyenne {((latestTrend.gtiRate + latestTrend.slaRate) / 2).toFixed(2)}%</span>
              ) : null}
            </div>
            <div
              className="ticket-chart"
              style={
                complianceTrend.length > 0
                  ? { gridTemplateColumns: `repeat(${Math.min(complianceTrend.length, 10)}, minmax(0, 1fr))` }
                  : undefined
              }
            >
              {complianceTrend.length === 0 ? (
                <p className="ticket-activity-empty">Pas assez de donnees de conformite sur cette periode.</p>
              ) : (
                complianceTrend.map((point) => (
                  <div key={`compliance-${point.day}`} className="ticket-chart-item">
                    <div className="ticket-chart-track">
                      <div
                        className={`ticket-chart-bar ticket-chart-bar-${getComplianceStatus(
                          point.complianceAvg,
                          Math.round((effectiveTargetGti + effectiveTargetSla) / 2)
                        )}`}
                        style={{ height: `${point.complianceAvg}%` }}
                      />
                    </div>
                    <span>{point.label}</span>
                  </div>
                ))
              )}
            </div>
            {latestTrend ? (
              <div className="meta" style={{ marginTop: 12 }}>
                <span className="meta-item">GTI: {latestTrend.gtiRate}%</span>
                <span className="meta-item">SLA: {latestTrend.slaRate}%</span>
              </div>
            ) : null}
          </article>

          <article className="ticket-panel ticket-activity">
            <div className="ticket-activity-head">
              <h2>Tickets a risque SLA</h2>
              <span className="meta-item">
                {slaRisk ? `${slaRisk.totalAtRisk} a risque / ${slaRisk.overdueCount} en retard` : "Indisponible"}
              </span>
            </div>
            <p className="ticket-dashboard-hint" style={{ marginBottom: 8 }}>
              Seuil actuel de pre-alerte : {warningMinutes} minutes.
            </p>
            {slaRisk ? (
              <div className="meta" style={{ marginTop: 10, marginBottom: 10, flexWrap: "wrap" }}>
                <span className="kpi-status-pill kpi-status-pill-critical">Retard: {slaRisk.windows.overdue}</span>
                <span className="kpi-status-pill kpi-status-pill-warning">
                  Echeance ≤ 30m: {slaRisk.windows.dueIn30m}
                </span>
                <span className="kpi-status-pill kpi-status-pill-warning">
                  Echeance 31-60m: {slaRisk.windows.dueIn60m}
                </span>
                <span className="kpi-status-pill kpi-status-pill-warning">
                  Echeance 61-120m: {slaRisk.windows.dueIn120m}
                </span>
              </div>
            ) : null}
            {slaRisk ? (
              <div className="meta" style={{ marginTop: 0, marginBottom: 8, flexWrap: "wrap" }}>
                <span className="meta-item">P1: {slaRisk.byPriority.P1 ?? 0}</span>
                <span className="meta-item">P2: {slaRisk.byPriority.P2 ?? 0}</span>
                <span className="meta-item">P3: {slaRisk.byPriority.P3 ?? 0}</span>
              </div>
            ) : null}
            <div className="ticket-activity-list">
              {!slaRisk || slaRisk.items.length === 0 ? (
                <p className="ticket-activity-empty">Aucun ticket a risque SLA sur le seuil actuel.</p>
              ) : (
                slaRisk.items.map((item) => (
                  <article key={item.id} className="ticket-activity-item">
                    <p>{item.title}</p>
                    <span>
                      {item.contractPriority} — {item.clientName} — SLA{" "}
                      {dashboardDateTimeFr.format(new Date(item.slaDueAt))}
                    </span>
                    <span
                      className={`kpi-status-pill kpi-status-pill-${
                        item.riskLevel === "OVERDUE" ? "critical" : "warning"
                      }`}
                    >
                      {item.riskLevel === "OVERDUE"
                        ? `En retard de ${Math.abs(item.remainingMinutes)} min`
                        : `Risque (${item.remainingMinutes} min restantes)`}
                    </span>
                    <RiskTicketActions ticketId={item.id} accessToken={accessToken} engineers={engineers} />
                  </article>
                ))
              )}
            </div>
          </article>

          <article className="ticket-panel ticket-activity">
            <div className="ticket-activity-head">
              <h2>Tickets recents</h2>
              <Link href="/tickets" className="ticket-activity-all">
                Voir tout
              </Link>
            </div>
            <div className="ticket-activity-list">
              {recentTickets.length === 0 ? (
                <p className="ticket-activity-empty">
                  Aucun ticket en base pour le moment.{" "}
                  <Link href="/tickets/new">Creer un ticket</Link>
                </p>
              ) : (
                recentTickets.map((t) => (
                  <Link key={t.id} href={`/tickets/${t.id}`} className="ticket-activity-item ticket-activity-link">
                    <p>{t.title}</p>
                    <span>
                      {t.status} — {t.priority} — {dashboardDateTimeFr.format(new Date(t.createdAt))}
                    </span>
                  </Link>
                ))
              )}
            </div>
          </article>
        </section>
      </section>
    </main>
  );
}
