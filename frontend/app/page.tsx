import Link from "next/link";
import { cookies } from "next/headers";
import { getTicketsWithToken } from "../lib/api";
import { loadAggregatedReportsForSession } from "../lib/reports-with-session";
import { ticketPriorities, ticketStatuses, type Ticket } from "../lib/ticket-types";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const accessToken = (await cookies()).get("tf_access_token")?.value;
  const { tickets: ticketsReport, contracts: contractsReport, maintenance: maintenanceReport } =
    await loadAggregatedReportsForSession(accessToken);
  let recentTickets: Ticket[] = [];

  try {
    recentTickets = accessToken ? (await getTicketsWithToken(accessToken)).slice(0, 8) : [];
  } catch {
    recentTickets = [];
  }

  const kpis = [
    {
      label: "Total tickets",
      value: String(ticketsReport.total),
      sub: accessToken ? "Perimetre selon le role du compte" : "Connexion requise pour les indicateurs"
    },
    {
      label: "Tickets ouverts",
      value: String(ticketsReport.open),
      sub: "Non clotures"
    },
    {
      label: "Contrats actifs",
      value: String(contractsReport.active),
      sub: `Expires : ${contractsReport.expired}`
    },
    {
      label: "Maintenances",
      value: String(maintenanceReport.total),
      sub: `Terminees : ${maintenanceReport.done}`
    }
  ];

  const priorityEntries = Object.entries(ticketsReport.byPriority);
  const maxPriority = Math.max(...priorityEntries.map(([, v]) => v), 1);

  return (
    <main className="container">
      <div className="page-header">
        <div>
          <h1>Accueil</h1>
          <p>Vue d ensemble des tickets, contrats et maintenances.</p>
        </div>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 10, alignItems: "center" }}>
          {accessToken ? (
            <>
              <Link className="button" href="/tickets/new">
                Nouveau ticket
              </Link>
              <Link className="button ghost" href="/dashboard">
                Dashboard
              </Link>
            </>
          ) : (
            <Link className="button" href="/login">
              Connexion
            </Link>
          )}
        </div>
      </div>

      <section className="report-grid">
        {kpis.map((item) => (
          <article key={item.label} className="card stat-card">
            <p className="label">{item.label}</p>
            <p className="value">{item.value}</p>
            <p style={{ margin: "8px 0 0", fontSize: 13, color: "var(--muted)" }}>{item.sub}</p>
          </article>
        ))}
      </section>

      <section className="report-grid">
        <article className="card">
          <h3>Taux de cloture tickets</h3>
          <p style={{ margin: "0 0 12px", color: "var(--muted)", fontSize: 14 }}>
            {ticketsReport.closureRate}% clotures ({ticketsReport.closed} / {ticketsReport.total}).
          </p>
          <div className="bars">
            <div className="bar-row">
              <div className="bar-head">
                <span>Progression</span>
                <span>{ticketsReport.closureRate}%</span>
              </div>
              <div className="bar-track">
                <div className="bar-fill" style={{ width: `${Math.min(100, ticketsReport.closureRate)}%` }} />
              </div>
            </div>
          </div>
        </article>

        <article className="card">
          <h3>Tickets par priorite</h3>
          {priorityEntries.some(([, v]) => v > 0) ? (
            <div className="bars">
              {priorityEntries.map(([label, value]) => (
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
          ) : (
            <p style={{ margin: 0, color: "var(--muted)", fontSize: 14 }}>
              {accessToken ? "Aucune donnee sur cette periode." : "Connexion requise pour afficher la repartition."}
            </p>
          )}
        </article>
      </section>

      <section className="card">
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "flex-start",
            gap: 16,
            flexWrap: "wrap",
            marginBottom: 4
          }}
        >
          <div>
            <h2 style={{ margin: 0, fontSize: "1.25rem" }}>Tickets recents</h2>
            <p style={{ margin: "6px 0 0", color: "var(--muted)", fontSize: 14 }}>
              Apercu des derniers tickets du perimetre autorise.
            </p>
          </div>
          {accessToken ? (
            <Link className="button ghost" href="/tickets">
              Voir tout
            </Link>
          ) : null}
        </div>

        <form className="tickets-filter-form" action="/tickets" method="get" role="search" style={{ marginTop: 16 }}>
          <label className="tickets-filter-field tickets-filter-field-wide">
            <span className="tickets-filter-label">Recherche</span>
            <input
              type="search"
              name="q"
              placeholder="Titre, ID..."
              className="tickets-filter-input"
              autoComplete="off"
            />
          </label>
          <label className="tickets-filter-field">
            <span className="tickets-filter-label">Statut</span>
            <select name="status" className="tickets-filter-select" defaultValue="">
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
            <select name="priority" className="tickets-filter-select" defaultValue="">
              <option value="">Toutes</option>
              {ticketPriorities.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>
          </label>
          <div className="tickets-filter-actions">
            <button type="submit" className="button">
              Filtrer sur la liste
            </button>
          </div>
        </form>

        <div className="table-wrap" style={{ marginTop: 16 }}>
          <table className="table">
            <thead>
              <tr>
                <th>Date</th>
                <th>ID</th>
                <th>Titre</th>
                <th>Priorite</th>
                <th>Statut</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {recentTickets.length === 0 ? (
                <tr>
                  <td colSpan={6} className="empty-state">
                    {accessToken ? (
                      <>
                        Aucun ticket recent.{" "}
                        <Link href="/tickets/new">Creer un ticket</Link> ou{" "}
                        <Link href="/tickets">ouvrir la liste</Link>.
                      </>
                    ) : (
                      <>
                        <Link href="/login">Connexion</Link> pour afficher les tickets du perimetre autorise.
                      </>
                    )}
                  </td>
                </tr>
              ) : (
                recentTickets.map((t) => (
                  <tr key={t.id}>
                    <td>{new Date(t.createdAt).toLocaleString("fr-FR")}</td>
                    <td>
                      <code style={{ fontSize: 12 }}>{t.id.slice(0, 8)}…</code>
                    </td>
                    <td>{t.title.length > 48 ? `${t.title.slice(0, 48)}…` : t.title}</td>
                    <td>
                      <span className={`badge badge-priority-${t.priority}`}>{t.priority}</span>
                    </td>
                    <td>
                      <span className={`badge badge-status-${t.status}`}>{t.status}</span>
                    </td>
                    <td>
                      <Link href={`/tickets/${t.id}`} className="button ghost" style={{ padding: "6px 12px" }}>
                        Voir
                      </Link>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </main>
  );
}
