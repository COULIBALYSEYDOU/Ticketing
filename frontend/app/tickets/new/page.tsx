import Link from "next/link";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import {
  getCatalogEngineersWithToken,
  getClientsWithToken,
  getEquipmentsWithToken,
  getMe
} from "../../../lib/api";
import { TicketCreateForm } from "../../../components/ticket-create-form";

function toDatetimeLocalValue(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

type NewTicketPageProps = {
  searchParams?: Promise<{ clientId?: string }>;
};

export default async function NewTicketPage({ searchParams }: NewTicketPageProps) {
  const accessToken = (await cookies()).get("tf_access_token")?.value;
  if (!accessToken) {
    redirect("/login");
  }

  let me: Awaited<ReturnType<typeof getMe>>;
  try {
    me = await getMe(accessToken);
  } catch {
    redirect("/login");
  }

  const canAssignEngineer = me.role !== "CLIENT";

  const params = searchParams ? await searchParams : {};
  let clients: Awaited<ReturnType<typeof getClientsWithToken>> = [];
  let clientsError: string | null = null;

  try {
    clients = await getClientsWithToken(accessToken);
  } catch (error) {
    clientsError =
      error instanceof Error ? error.message : "Impossible de charger la liste des clients.";
  }

  const defaultClientId =
    params.clientId && clients.some((c) => c.id === params.clientId) ? params.clientId : (clients[0]?.id ?? "");

  let equipments: Awaited<ReturnType<typeof getEquipmentsWithToken>> = [];
  if (defaultClientId) {
    try {
      equipments = await getEquipmentsWithToken(accessToken, defaultClientId);
    } catch {
      equipments = [];
    }
  }

  let engineers: Awaited<ReturnType<typeof getCatalogEngineersWithToken>> = [];
  if (canAssignEngineer) {
    try {
      engineers = await getCatalogEngineersWithToken(accessToken);
    } catch {
      engineers = [];
    }
  }

  const defaultCreatedAtLocal = toDatetimeLocalValue(new Date());

  return (
    <main className="container">
      <div className="page-header">
        <div>
          <h1>Creer un ticket</h1>
          <p>Declaration d incident avec priorite, client et equipement.</p>
        </div>
        <div className="actions">
          {me.role !== "CLIENT" ? (
            <Link className="button ghost" href="/clients/new">
              Nouveau client
            </Link>
          ) : null}
          <Link className="button ghost" href="/tickets">
            Retour a la liste
          </Link>
        </div>
      </div>
      <section className="card">
        {clientsError ? (
          <p className="error">{clientsError}</p>
        ) : clients.length === 0 ? (
          <p className="empty-state">
            Aucun client disponible. Ajoutez un client en base (ou via seed) avant de creer un ticket.
          </p>
        ) : (
          <TicketCreateForm
            clients={clients}
            equipments={equipments}
            engineers={engineers}
            defaultClientId={defaultClientId}
            defaultCreatedAtLocal={defaultCreatedAtLocal}
            canAssignEngineer={canAssignEngineer}
          />
        )}
      </section>
    </main>
  );
}
