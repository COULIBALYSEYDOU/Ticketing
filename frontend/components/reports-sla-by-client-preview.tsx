import Link from "next/link";
import type { SlaByClientReport } from "../lib/ticket-types";

type ReportsSlaByClientPreviewProps = {
  report: SlaByClientReport;
  previewQuery: string;
};

function riskPillClass(level: "CRITICAL" | "WARNING" | "OK"): string {
  if (level === "CRITICAL") return "kpi-status-pill-critical";
  if (level === "WARNING") return "kpi-status-pill-warning";
  return "kpi-status-pill-ok";
}

function riskLabel(level: "CRITICAL" | "WARNING" | "OK"): string {
  if (level === "CRITICAL") return "Critique";
  if (level === "WARNING") return "Vigilance";
  return "OK";
}

export function ReportsSlaByClientPreview({ report, previewQuery }: ReportsSlaByClientPreviewProps) {
  const rows = [...report.clients].sort((a, b) => b.riskScore - a.riskScore);

  return (
    <section className="card" style={{ marginBottom: 16 }}>
      <h2 style={{ marginTop: 0 }}>Apercu SLA par client</h2>
      <p style={{ color: "var(--muted)", fontSize: 14, marginTop: 0 }}>
        Periode {report.periodDays} jour(s)
        {report.contractPriority ? ` — priorite contrat ${report.contractPriority}` : ""} —{" "}
        {report.totalTickets} ticket(s), {report.totalClients} client(s). Genere le{" "}
        {new Date(report.generatedAt).toLocaleString("fr-FR")}.
      </p>
      <p style={{ marginBottom: 12 }}>
        <Link className="button ghost" href={`/dashboard?${previewQuery}`}>
          Voir le detail dans le dashboard
        </Link>
      </p>
      <div style={{ overflowX: "auto" }}>
        <table className="table" style={{ minWidth: 720 }}>
          <thead>
            <tr>
              <th>Client</th>
              <th>Tickets</th>
              <th>SLA %</th>
              <th>GTI %</th>
              <th>Score risque</th>
              <th>Niveau</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.clientId}>
                <td>{row.clientName}</td>
                <td>{row.totalTickets}</td>
                <td>{row.slaRate}%</td>
                <td>{row.gtiRate}%</td>
                <td>{row.riskScore}</td>
                <td>
                  <span className={`kpi-status-pill ${riskPillClass(row.riskLevel)}`}>
                    {riskLabel(row.riskLevel)}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {report.topRecurringIncidents.length > 0 ? (
        <div style={{ marginTop: 16 }}>
          <h3 style={{ marginTop: 0, fontSize: 16 }}>Incidents recurrents (top)</h3>
          <ul style={{ margin: 0, paddingLeft: 18, color: "var(--muted)", fontSize: 14 }}>
            {report.topRecurringIncidents.slice(0, 5).map((inc) => (
              <li key={inc.title}>
                <strong style={{ color: "var(--foreground)" }}>{inc.title}</strong> — {inc.count} occurrence(s)
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </section>
  );
}
