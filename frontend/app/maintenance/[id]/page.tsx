import Link from "next/link";
import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { getMaintenanceByIdWithToken } from "../../../lib/api";
import { MaintenanceStatusForm } from "../../../components/maintenance-status-form";

export const dynamic = "force-dynamic";

type MaintenanceDetailPageProps = {
  params: Promise<{ id: string }> | { id: string };
};

export default async function MaintenanceDetailPage({ params }: MaintenanceDetailPageProps) {
  const resolved = typeof (params as Promise<{ id: string }>).then === "function" ? await (params as Promise<{ id: string }>) : (params as { id: string });
  const { id } = resolved;
  const accessToken = (await cookies()).get("tf_access_token")?.value;
  if (!accessToken) {
    redirect("/login");
  }

  let maintenance;
  try {
    maintenance = await getMaintenanceByIdWithToken(accessToken, id);
  } catch {
    notFound();
  }

  return (
    <main className="container">
      <div className="page-header">
        <div>
          <h1>Maintenance</h1>
          <p>Identifiant {maintenance.id}</p>
        </div>
        <Link className="button ghost" href="/maintenance">
          Retour liste
        </Link>
      </div>

      <section className="card">
        <h3>Informations</h3>
        <div className="meta">
          <span className={`badge badge-status-${maintenance.status}`}>{maintenance.status}</span>
          <span className="meta-item">Type {maintenance.type}</span>
          <span className="meta-item">Planifie {new Date(maintenance.scheduledAt).toLocaleString("fr-FR")}</span>
          {maintenance.performedAt ? (
            <span className="meta-item">Realise {new Date(maintenance.performedAt).toLocaleString("fr-FR")}</span>
          ) : null}
        </div>
        <p className="meta-item" style={{ marginTop: 12 }}>
          Client {maintenance.clientId}
          {maintenance.equipmentId ? ` — Equipement ${maintenance.equipmentId}` : ""}
        </p>
        {maintenance.reportPdfUrl ? (
          <p style={{ marginTop: 8 }}>
            <a href={maintenance.reportPdfUrl} target="_blank" rel="noreferrer">
              Lien rapport PDF
            </a>
          </p>
        ) : null}
      </section>

      <section className="card" style={{ marginTop: 16 }}>
        <h3>Mettre a jour le statut</h3>
        <MaintenanceStatusForm maintenance={maintenance} />
      </section>
    </main>
  );
}
