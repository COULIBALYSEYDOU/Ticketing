import Link from "next/link";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getMaintenanceWithToken } from "../../lib/api";
import { loadMaintenanceReportForSession } from "../../lib/reports-with-session";
import { maintenanceStatuses, maintenanceTypes } from "../../lib/ticket-types";

export const dynamic = "force-dynamic";

type MaintenancePageProps = {
  searchParams?: { status?: string; type?: string; search?: string } | Promise<{ status?: string; type?: string; search?: string }>;
};

export default async function MaintenancePage({ searchParams }: MaintenancePageProps) {
  const accessToken = (await cookies()).get("tf_access_token")?.value;
  if (!accessToken) {
    redirect("/login");
  }
  const [items, report] = await Promise.all([
    getMaintenanceWithToken(accessToken),
    loadMaintenanceReportForSession(accessToken)
  ]);
  const params =
    searchParams && typeof (searchParams as Promise<{ status?: string; type?: string; search?: string }>).then === "function"
      ? await (searchParams as Promise<{ status?: string; type?: string; search?: string }>)
      : (searchParams as { status?: string; type?: string; search?: string } | undefined);

  const filtered = items.filter((m) => {
    const matchStatus = params?.status ? m.status === params.status : true;
    const matchType = params?.type ? m.type === params.type : true;
    const q = (params?.search ?? "").trim().toLowerCase();
    const matchSearch = q ? m.id.toLowerCase().includes(q) || m.clientId.toLowerCase().includes(q) : true;
    return matchStatus && matchType && matchSearch;
  });

  const maxStatus = Math.max(...Object.values(report.byStatus), 1);
  const maxType = Math.max(...Object.values(report.byType), 1);

  return (
    <main className="container">
      <div className="page-header">
        <div>
          <h1>Maintenance</h1>
          <p>Planning preventif / curatif et suivi des interventions.</p>
        </div>
        <Link className="button" href="/maintenance/new">
          Nouvelle maintenance
        </Link>
      </div>

      <section className="report-grid">
        <article className="card stat-card">
          <p className="label">Total</p>
          <p className="value">{report.total}</p>
        </article>
        <article className="card stat-card">
          <p className="label">Terminees</p>
          <p className="value">{report.done}</p>
        </article>
        <article className="card stat-card">
          <p className="label">En cours / planifie</p>
          <p className="value">{report.pending}</p>
        </article>
      </section>

      <section className="report-grid">
        <article className="card">
          <h3>Par statut</h3>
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
          <h3>Par type</h3>
          <div className="bars">
            {Object.entries(report.byType).map(([label, value]) => (
              <div key={label} className="bar-row">
                <div className="bar-head">
                  <span>{label}</span>
                  <span>{value}</span>
                </div>
                <div className="bar-track">
                  <div className="bar-fill alt" style={{ width: `${(value / maxType) * 100}%` }} />
                </div>
              </div>
            ))}
          </div>
        </article>
      </section>

      <section className="card">
        <form className="filter-row" method="GET">
          <label className="field">
            <span>Statut</span>
            <select name="status" defaultValue={params?.status ?? ""}>
              <option value="">Tous</option>
              {maintenanceStatuses.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            <span>Type</span>
            <select name="type" defaultValue={params?.type ?? ""}>
              <option value="">Tous</option>
              {maintenanceTypes.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            <span>Recherche</span>
            <input name="search" defaultValue={params?.search ?? ""} placeholder="id ou client" />
          </label>
          <button className="button" type="submit">
            Filtrer
          </button>
        </form>
      </section>

      {filtered.length === 0 ? (
        <p className="card empty-state">Aucune maintenance trouvee.</p>
      ) : (
        <div className="list">
          {filtered.map((m) => (
            <article key={m.id} className="card">
              <h3>
                {m.type} — {new Date(m.scheduledAt).toLocaleString("fr-FR")}
              </h3>
              <div className="meta">
                <span className={`badge badge-status-${m.status}`}>{m.status}</span>
                <span className="meta-item">Client {m.clientId}</span>
                {m.equipmentId ? <span className="meta-item">Equipement {m.equipmentId}</span> : null}
              </div>
              <Link href={`/maintenance/${m.id}`}>Voir le detail</Link>
            </article>
          ))}
        </div>
      )}
    </main>
  );
}
