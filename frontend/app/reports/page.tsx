import Link from "next/link";
import { cookies } from "next/headers";
import { ReportsPilotageExports } from "../../components/reports-pilotage-exports";
import { ReportsSlaByClientPreview } from "../../components/reports-sla-by-client-preview";
import { getMe, getSlaByClientReportWithToken } from "../../lib/api";
import type { SlaByClientReport, UserRole } from "../../lib/ticket-types";

export const dynamic = "force-dynamic";

function apiBase(): string {
  return process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:3001/api";
}

const internalOperationalExports = [
  {
    href: "/api/reports/export/tickets-csv",
    title: "Export tickets (CSV)",
    description: "Liste des tickets avec statut, priorite, dates et client."
  },
  {
    href: "/api/reports/export/contracts-csv",
    title: "Export contrats (CSV)",
    description: "Numeros de contrat, dates de validite et client."
  },
  {
    href: "/api/reports/export/maintenance-csv",
    title: "Export maintenance (CSV)",
    description: "Interventions planifiees et statuts."
  },
  {
    href: "/api/reports/export/summary-json",
    title: "Resume agrege (JSON)",
    description: "Indicateurs synthetiques tickets, contrats et maintenance."
  }
] as const;

type ReportsSearchParams = {
  days?: string;
  contractPriority?: string;
};

type ReportsPageProps = {
  searchParams?: ReportsSearchParams | Promise<ReportsSearchParams>;
};

async function resolveReportsSearchParams(
  searchParams: ReportsPageProps["searchParams"]
): Promise<ReportsSearchParams | undefined> {
  if (!searchParams) {
    return undefined;
  }
  if (typeof (searchParams as Promise<ReportsSearchParams>).then === "function") {
    return await (searchParams as Promise<ReportsSearchParams>);
  }
  return searchParams as ReportsSearchParams;
}

function isContractPriority(value: string | undefined): value is "P1" | "P2" | "P3" {
  return value === "P1" || value === "P2" || value === "P3";
}

const PILOT_ROLES: UserRole[] = ["SUPER_ADMIN", "ENGINEER", "COMMERCIAL"];

export default async function ReportsPage({ searchParams }: ReportsPageProps) {
  const base = apiBase();
  const params = await resolveReportsSearchParams(searchParams);
  const parsedDays = Number.parseInt(params?.days ?? "30", 10);
  const selectedDays = Number.isNaN(parsedDays) || parsedDays <= 0 ? 30 : Math.min(parsedDays, 365);
  const rawContractPriority = params?.contractPriority?.trim();
  const selectedContractPriority = isContractPriority(rawContractPriority) ? rawContractPriority : undefined;

  const previewQuery = new URLSearchParams({
    days: String(selectedDays),
    ...(selectedContractPriority ? { contractPriority: selectedContractPriority } : {})
  }).toString();

  const cookieStore = await cookies();
  const accessToken = cookieStore.get("tf_access_token")?.value;

  let pilotAccess: "full" | "need_login" | "client_only" = "need_login";
  let slaReport: SlaByClientReport | null = null;
  let slaPreviewError: string | null = null;

  if (accessToken) {
    try {
      const me = await getMe(accessToken);
      if (me.role === "CLIENT") {
        pilotAccess = "client_only";
      } else if (PILOT_ROLES.includes(me.role)) {
        pilotAccess = "full";
        try {
          slaReport = await getSlaByClientReportWithToken(accessToken, selectedDays, selectedContractPriority);
        } catch (error) {
          slaPreviewError =
            error instanceof Error ? error.message : "Impossible de charger l apercu SLA par client.";
        }
      } else {
        pilotAccess = "need_login";
      }
    } catch {
      pilotAccess = "need_login";
    }
  }

  return (
    <main className="container">
      <div className="page-header">
        <div>
          <h1>Rapports et exports</h1>
          <p>Telechargez les donnees generees par l API Upsilon Business Solutions (CSV ou JSON).</p>
        </div>
        <Link className="button ghost" href="/dashboard">
          Dashboard
        </Link>
      </div>

      <section className="card" style={{ marginBottom: 16 }}>
        <h2 style={{ marginTop: 0 }}>API utilisee</h2>
        <p style={{ marginBottom: 0, color: "var(--muted)", fontSize: 14 }}>
          Base : <code style={{ wordBreak: "break-all" }}>{base}</code> — definir{" "}
          <code>NEXT_PUBLIC_API_BASE_URL</code> si le backend n ecoute pas ce port par defaut.
        </p>
      </section>

      {pilotAccess === "full" ? (
        <>
          <form method="get" className="tickets-filter-form card" style={{ marginBottom: 16, padding: 16 }}>
            <h2 style={{ marginTop: 0, width: "100%" }}>Filtres apercu pilotage</h2>
            <label className="tickets-filter-field">
              <span className="tickets-filter-label">Periode (jours)</span>
              <select name="days" className="tickets-filter-select" defaultValue={String(selectedDays)}>
                <option value="7">7</option>
                <option value="14">14</option>
                <option value="30">30</option>
                <option value="60">60</option>
                <option value="90">90</option>
                <option value="180">180</option>
                <option value="365">365</option>
              </select>
            </label>
            <label className="tickets-filter-field">
              <span className="tickets-filter-label">Priorite contrat</span>
              <select
                name="contractPriority"
                className="tickets-filter-select"
                defaultValue={selectedContractPriority ?? ""}
              >
                <option value="">Toutes</option>
                <option value="P1">P1</option>
                <option value="P2">P2</option>
                <option value="P3">P3</option>
              </select>
            </label>
            <div className="tickets-filter-actions">
              <button type="submit" className="button">
                Actualiser l apercu
              </button>
            </div>
          </form>
          {slaPreviewError ? (
            <section className="card" style={{ marginBottom: 16 }}>
              <p className="error" style={{ margin: 0 }}>
                {slaPreviewError}
              </p>
            </section>
          ) : slaReport ? (
            <ReportsSlaByClientPreview report={slaReport} previewQuery={previewQuery} />
          ) : null}
        </>
      ) : null}

      <ReportsPilotageExports access={pilotAccess} />

      <section className="card" style={{ marginBottom: 16 }}>
        <h2 style={{ marginTop: 0 }}>Exports operations (CSV / JSON)</h2>
        {pilotAccess === "full" ? (
          <ul className="reports-export-list">
            {internalOperationalExports.map((item) => (
              <li key={item.href}>
                <article className="card reports-export-card">
                  <h3>{item.title}</h3>
                  <p className="reports-export-desc">{item.description}</p>
                  <a className="button" href={item.href} target="_blank" rel="noreferrer">
                    Telecharger
                  </a>
                </article>
              </li>
            ))}
          </ul>
        ) : (
          <p style={{ color: "var(--muted)", fontSize: 14, marginBottom: 0 }}>
            {pilotAccess === "client_only"
              ? "Ces exports couvrent l ensemble de la plateforme : ils sont reserves aux roles internes (commercial, ingenieur, super admin)."
              : "Connexion avec un compte interne requise pour telecharger les exports tickets, contrats, maintenance et le resume JSON (session securisee via l application). "}
            {pilotAccess === "need_login" ? <Link href="/login">Se connecter</Link> : null}
          </p>
        )}
      </section>
    </main>
  );
}
