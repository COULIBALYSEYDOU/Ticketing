"use client";

import Link from "next/link";
import { useMemo, useState } from "react";

type ContractPriorityFilter = "" | "P1" | "P2" | "P3";

export type ReportsPilotageAccess = "full" | "need_login" | "client_only";

type ReportsPilotageExportsProps = {
  access: ReportsPilotageAccess;
};

const DAY_OPTIONS = [7, 14, 30, 60, 90, 180, 365] as const;

export function ReportsPilotageExports({ access }: ReportsPilotageExportsProps) {
  const [days, setDays] = useState<number>(30);
  const [contractPriority, setContractPriority] = useState<ContractPriorityFilter>("");

  const query = useMemo(() => {
    const p = new URLSearchParams({ days: String(days) });
    if (contractPriority) {
      p.set("contractPriority", contractPriority);
    }
    return p.toString();
  }, [days, contractPriority]);

  const kpiHref = `/api/reports/export/kpi-csv?${query}`;
  const managementHref = `/api/reports/export/management-csv?${query}`;

  return (
    <section className="card" style={{ marginBottom: 16 }}>
      <h2 style={{ marginTop: 0 }}>Exports pilotage SLA</h2>
      {access === "need_login" ? (
        <p style={{ color: "var(--muted)", fontSize: 14, marginBottom: 0 }}>
          Les exports KPI / management sont reserves aux comptes equipe (session requise).{" "}
          <Link href="/login">Se connecter</Link>
        </p>
      ) : access === "client_only" ? (
        <p style={{ color: "var(--muted)", fontSize: 14, marginBottom: 0 }}>
          Les exports multi-clients et l apercu SLA par client sont reserves aux roles internes (commercial,
          ingenieur, super admin).
        </p>
      ) : (
        <>
          <p style={{ color: "var(--muted)", fontSize: 14, marginTop: 0 }}>
            Memes filtres que sur le dashboard management : periode glissante (parametre <code>days</code>, 1 a
            365) et priorite de contrat optionnelle (<code>P1</code>, <code>P2</code>, <code>P3</code>). Le
            telechargement s appuie sur la session active (cookie securise).
          </p>
          <div
            style={{
              display: "flex",
              flexWrap: "wrap",
              gap: 12,
              alignItems: "flex-end",
              marginBottom: 16
            }}
          >
            <label style={{ display: "flex", flexDirection: "column", gap: 4, fontSize: 13 }}>
              Periode (jours)
              <select
                className="tickets-filter-input"
                value={days}
                onChange={(e) => setDays(Number.parseInt(e.target.value, 10))}
                aria-label="Periode en jours"
              >
                {DAY_OPTIONS.map((d) => (
                  <option key={d} value={d}>
                    {d} jours
                  </option>
                ))}
              </select>
            </label>
            <label style={{ display: "flex", flexDirection: "column", gap: 4, fontSize: 13 }}>
              Priorite contrat
              <select
                className="tickets-filter-input"
                value={contractPriority}
                onChange={(e) => setContractPriority(e.target.value as ContractPriorityFilter)}
                aria-label="Filtre priorite contrat"
              >
                <option value="">Toutes</option>
                <option value="P1">P1</option>
                <option value="P2">P2</option>
                <option value="P3">P3</option>
              </select>
            </label>
          </div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 10 }}>
            <a className="button" href={kpiHref} target="_blank" rel="noreferrer">
              Export KPI (CSV)
            </a>
            <a className="button ghost" href={managementHref} target="_blank" rel="noreferrer">
              Export management (CSV)
            </a>
            <Link className="button ghost" href="/dashboard">
              Ouvrir le dashboard
            </Link>
          </div>
        </>
      )}
    </section>
  );
}
