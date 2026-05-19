import Link from "next/link";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getTicketsWithToken } from "../../lib/api";
import { loadTicketsReportForSession } from "../../lib/reports-with-session";
import {
  ticketPriorities,
  ticketStatuses,
  type Ticket,
  type TicketPriority,
  type TicketStatus
} from "../../lib/ticket-types";

export const dynamic = "force-dynamic";

type TicketsSearchParams = {
  q?: string;
  status?: string;
  priority?: string;
  clientId?: string;
  atRisk?: string;
  sort?: string;
};

type TicketsPageProps = {
  searchParams?: TicketsSearchParams | Promise<TicketsSearchParams>;
};

async function resolveTicketsSearchParams(
  searchParams: TicketsPageProps["searchParams"]
): Promise<TicketsSearchParams | undefined> {
  if (!searchParams) {
    return undefined;
  }
  if (typeof (searchParams as Promise<TicketsSearchParams>).then === "function") {
    return await (searchParams as Promise<TicketsSearchParams>);
  }
  return searchParams as TicketsSearchParams;
}

function isTicketStatus(value: string | undefined): value is TicketStatus {
  return Boolean(value && ticketStatuses.includes(value as TicketStatus));
}

function isTicketPriority(value: string | undefined): value is TicketPriority {
  return Boolean(value && ticketPriorities.includes(value as TicketPriority));
}

function ticketMatchesFilters(
  ticket: Ticket,
  qLower: string,
  statusFilter: TicketStatus | "",
  priorityFilter: TicketPriority | "",
  clientIdFilter: string,
  atRiskOnly: boolean
): boolean {
  if (clientIdFilter && ticket.clientId !== clientIdFilter) {
    return false;
  }
  if (atRiskOnly) {
    if (!ticket.slaDueAt || ticket.resolvedAt || ticket.status === "CLOSED") {
      return false;
    }
  }
  if (statusFilter && ticket.status !== statusFilter) {
    return false;
  }
  if (priorityFilter && ticket.priority !== priorityFilter) {
    return false;
  }
  if (!qLower) {
    return true;
  }
  const haystack = [
    ticket.id,
    ticket.title,
    ticket.description ?? "",
    ticket.client?.name ?? "",
    ticket.status,
    ticket.priority
  ]
    .join(" ")
    .toLowerCase();
  return haystack.includes(qLower);
}

function getTicketSlaRiskBadge(
  ticket: Pick<Ticket, "slaDueAt" | "resolvedAt" | "status">
): { label: string; tone: "critical" | "warning" | "ok" } {
  if (!ticket.slaDueAt || ticket.resolvedAt || ticket.status === "CLOSED") {
    return { label: "SLA OK", tone: "ok" };
  }
  const remainingMinutes = Math.round((new Date(ticket.slaDueAt).getTime() - Date.now()) / 60000);
  if (remainingMinutes < 0) {
    return { label: `En retard (${Math.abs(remainingMinutes)} min)`, tone: "critical" };
  }
  if (remainingMinutes <= 120) {
    return { label: `A risque (${remainingMinutes} min)`, tone: "warning" };
  }
  return { label: "SLA OK", tone: "ok" };
}

function getTicketSlaUrgencyRank(ticket: Pick<Ticket, "slaDueAt" | "resolvedAt" | "status">): number {
  if (!ticket.slaDueAt || ticket.resolvedAt || ticket.status === "CLOSED") {
    return Number.MAX_SAFE_INTEGER;
  }
  return new Date(ticket.slaDueAt).getTime();
}

export default async function TicketsPage({ searchParams }: TicketsPageProps) {
  const params = await resolveTicketsSearchParams(searchParams);
  const query = (params?.q ?? "").trim();
  const qLower = query.toLowerCase();
  const rawStatus = params?.status?.trim() ?? "";
  const rawPriority = params?.priority?.trim() ?? "";
  const clientIdFilter = (params?.clientId ?? "").trim();
  const atRiskOnly = params?.atRisk === "1";
  const sortParam = (params?.sort ?? "").trim();
  const selectedSort: "default" | "sla_urgency" =
    sortParam === "default"
      ? "default"
      : sortParam === "sla_urgency"
        ? "sla_urgency"
        : atRiskOnly
          ? "sla_urgency"
          : "default";
  const statusFilter: TicketStatus | "" = isTicketStatus(rawStatus) ? rawStatus : "";
  const priorityFilter: TicketPriority | "" = isTicketPriority(rawPriority) ? rawPriority : "";

  const accessToken = (await cookies()).get("tf_access_token")?.value;
  if (!accessToken) {
    redirect("/login");
  }
  const [tickets, report] = await Promise.all([
    getTicketsWithToken(accessToken),
    loadTicketsReportForSession(accessToken)
  ]);
  const filteredTickets = tickets
    .filter((t) => ticketMatchesFilters(t, qLower, statusFilter, priorityFilter, clientIdFilter, atRiskOnly))
    .sort((a, b) => {
      if (selectedSort !== "sla_urgency") return 0;
      return getTicketSlaUrgencyRank(a) - getTicketSlaUrgencyRank(b);
    });

  const maxStatus = Math.max(...Object.values(report.byStatus), 1);
  const maxPriority = Math.max(...Object.values(report.byPriority), 1);

  const filteredClientName =
    clientIdFilter ? tickets.find((ticket) => ticket.clientId === clientIdFilter)?.client?.name ?? clientIdFilter : "";
  const hasActiveFilters = Boolean(
    query || statusFilter || priorityFilter || clientIdFilter || atRiskOnly || selectedSort === "sla_urgency"
  );
  const clearHref = "/tickets";

  return (
    <main className="container">
      <div className="page-header">
        <div>
          <h1>Tickets</h1>
          <p>Pilotage SAV, criticite, SLA et resolution.</p>
          {hasActiveFilters ? (
            <p style={{ marginTop: 8, color: "var(--muted)" }}>
              Filtres actifs
              {query ? ` — recherche « ${query} »` : ""}
              {statusFilter ? ` — statut ${statusFilter}` : ""}
              {priorityFilter ? ` — priorite ${priorityFilter}` : ""}
              {atRiskOnly ? " — SLA a risque" : ""}
              {selectedSort === "sla_urgency" ? " — tri urgence SLA" : ""}
              {clientIdFilter ? ` — client ${filteredClientName}` : ""}{" "}
              <Link href={clearHref} className="button ghost">
                Tout effacer
              </Link>
            </p>
          ) : null}
        </div>
        <Link className="button" href="/tickets/new">
          Nouveau ticket
        </Link>
      </div>

      <section className="card tickets-filter-bar">
        <form className="tickets-filter-form" action="/tickets" method="get" role="search">
          {clientIdFilter ? <input type="hidden" name="clientId" value={clientIdFilter} /> : null}
          <label className="tickets-filter-field tickets-filter-field-wide">
            <span className="tickets-filter-label">Recherche</span>
            <input
              type="search"
              name="q"
              defaultValue={query}
              placeholder="Titre, description, ID, client..."
              className="tickets-filter-input"
              autoComplete="off"
            />
          </label>
          <label className="tickets-filter-field">
            <span className="tickets-filter-label">Statut</span>
            <select name="status" className="tickets-filter-select" defaultValue={statusFilter || ""}>
              <option value="">Tous</option>
              {ticketStatuses.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </label>
          <label className="tickets-filter-field">
            <span className="tickets-filter-label">Priorite</span>
            <select name="priority" className="tickets-filter-select" defaultValue={priorityFilter || ""}>
              <option value="">Toutes</option>
              {ticketPriorities.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>
          </label>
          <label className="tickets-filter-field">
            <span className="tickets-filter-label">Tri</span>
            <select name="sort" className="tickets-filter-select" defaultValue={selectedSort}>
              <option value="default">Defaut</option>
              <option value="sla_urgency">Urgence SLA</option>
            </select>
          </label>
          <label
            className="tickets-filter-field"
            style={{ display: "flex", alignItems: "center", gap: 8, paddingTop: 18 }}
          >
            <input
              type="checkbox"
              name="atRisk"
              value="1"
              defaultChecked={atRiskOnly}
              style={{ width: 16, height: 16 }}
            />
            <span className="tickets-filter-label" style={{ margin: 0 }}>
              SLA a risque uniquement
            </span>
          </label>
          <div className="tickets-filter-actions">
            <button type="submit" className="button">
              Appliquer
            </button>
            {hasActiveFilters ? (
              <Link href={clearHref} className="button ghost">
                Reinitialiser
              </Link>
            ) : null}
          </div>
        </form>
      </section>

      <section className="report-grid">
        <article className="card stat-card">
          <p className="label">Total tickets</p>
          <p className="value">{report.total}</p>
        </article>
        <article className="card stat-card">
          <p className="label">Tickets ouverts</p>
          <p className="value">{report.open}</p>
        </article>
        <article className="card stat-card">
          <p className="label">Tickets clotures</p>
          <p className="value">{report.closed}</p>
        </article>
        <article className="card stat-card">
          <p className="label">Taux de cloture</p>
          <p className="value">{report.closureRate}%</p>
        </article>
      </section>

      <section className="report-grid">
        <article className="card">
          <h3>Repartition par statut</h3>
          <div className="bars">
            {Object.entries(report.byStatus).map(([label, value]) => (
              <div key={label} className="bar-row">
                <div className="bar-head">
                  <span>{label}</span>
                  <span>{value}</span>
                </div>
                <div className="bar-track">
                  <div className="bar-fill" style={{ width: `${(value / maxStatus) * 100}%` }} />
                </div>
              </div>
            ))}
          </div>
        </article>

        <article className="card">
          <h3>Repartition par priorite</h3>
          <div className="bars">
            {Object.entries(report.byPriority).map(([label, value]) => (
              <div key={label} className="bar-row">
                <div className="bar-head">
                  <span>{label}</span>
                  <span>{value}</span>
                </div>
                <div className="bar-track">
                  <div className="bar-fill alt" style={{ width: `${(value / maxPriority) * 100}%` }} />
                </div>
              </div>
            ))}
          </div>
        </article>
      </section>

      {tickets.length === 0 ? (
        <p className="card empty-state">Aucun ticket trouve.</p>
      ) : filteredTickets.length === 0 ? (
        <p className="card empty-state">
          Aucun ticket ne correspond a cette recherche.{" "}
          <Link href="/tickets">Voir tous les tickets</Link>
        </p>
      ) : (
        <div className="list">
          {filteredTickets.map((ticket) => (
            <article key={ticket.id} className="card">
              <h3>{ticket.title}</h3>
              <p>{ticket.description}</p>
              <div className="meta">
                {(() => {
                  const risk = getTicketSlaRiskBadge(ticket);
                  return (
                    <span className={`kpi-status-pill kpi-status-pill-${risk.tone}`}>
                      {risk.label}
                    </span>
                  );
                })()}
                <span className={`badge badge-priority-${ticket.priority}`}>{ticket.priority}</span>
                <span className={`badge badge-status-${ticket.status}`}>{ticket.status}</span>
                <span className="meta-item">
                  Cree le {new Date(ticket.createdAt).toLocaleString("fr-FR")}
                </span>
                <span className="meta-item">
                  SLA {ticket.slaDueAt ? new Date(ticket.slaDueAt).toLocaleString("fr-FR") : "N/A"}
                </span>
                <span className="meta-item">Client {ticket.client?.name ?? ticket.clientId}</span>
              </div>
              <Link href={`/tickets/${ticket.id}`}>Voir le detail</Link>
            </article>
          ))}
        </div>
      )}
    </main>
  );
}
