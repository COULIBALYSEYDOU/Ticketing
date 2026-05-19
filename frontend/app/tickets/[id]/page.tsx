import Link from "next/link";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getAuditEvents, getTicketByIdWithToken } from "../../../lib/api";
import { TicketEscalateForm } from "../../../components/ticket-escalate-form";
import { TicketStatusForm } from "../../../components/ticket-status-form";

export const dynamic = "force-dynamic";

type TicketDetailsPageProps = {
  params: Promise<{ id: string }>;
  searchParams?: { from?: string } | Promise<{ from?: string }>;
};

export default async function TicketDetailsPage({ params, searchParams }: TicketDetailsPageProps) {
  const { id } = await params;
  const resolvedSearchParams =
    searchParams &&
    typeof (searchParams as Promise<{ from?: string }>).then === "function"
      ? await (searchParams as Promise<{ from?: string }>)
      : (searchParams as { from?: string } | undefined);
  const fromNotifications = resolvedSearchParams?.from === "notifications";
  const accessToken = (await cookies()).get("tf_access_token")?.value;
  if (!accessToken) {
    redirect("/login");
  }
  let ticket: Awaited<ReturnType<typeof getTicketByIdWithToken>> | null = null;
  let ticketError: string | null = null;
  try {
    ticket = await getTicketByIdWithToken(accessToken, id);
  } catch (error) {
    ticketError = error instanceof Error ? error.message : "Ticket introuvable.";
  }

  if (!ticket) {
    return (
      <main className="container">
        <div className="page-header">
          <div>
            <h1>Ticket indisponible</h1>
            <p>{ticketError ?? "Le ticket demande n existe pas ou n est plus accessible."}</p>
          </div>
          <Link className="button ghost" href="/tickets">
            Retour a la liste
          </Link>
          {fromNotifications ? (
            <Link className="button ghost" href="/notifications" style={{ marginLeft: 8 }}>
              Retour notifications
            </Link>
          ) : null}
        </div>
      </main>
    );
  }

  const auditEvents = await getAuditEvents(accessToken, "Ticket", id);

  return (
    <main className="container">
      <div className="page-header">
        <div>
          <h1>{ticket.title}</h1>
          <p>Ticket #{ticket.id}</p>
        </div>
        <Link className="button ghost" href="/tickets">
          Retour a la liste
        </Link>
      </div>

      <article className="card">
        <p>{ticket.description}</p>
        <div className="meta">
          <span className={`badge badge-priority-${ticket.priority}`}>{ticket.priority}</span>
          <span className={`badge badge-status-${ticket.status}`}>{ticket.status}</span>
          <span className="meta-item">Contrat {ticket.contractPriority}</span>
          <span className="meta-item">Impact {ticket.impact}</span>
          <span className="meta-item">Urgence {ticket.urgency}</span>
        </div>
        <div className="meta">
          <span className="meta-item">
            GTI {ticket.gtiDueAt ? new Date(ticket.gtiDueAt).toLocaleString("fr-FR") : "N/A"}
          </span>
          <span className="meta-item">
            SLA {ticket.slaDueAt ? new Date(ticket.slaDueAt).toLocaleString("fr-FR") : "N/A"}
          </span>
          <span className="meta-item">
            Ack {ticket.ackAt ? new Date(ticket.ackAt).toLocaleString("fr-FR") : "N/A"}
          </span>
          <span className="meta-item">
            Resolue le {ticket.resolvedAt ? new Date(ticket.resolvedAt).toLocaleString("fr-FR") : "N/A"}
          </span>
        </div>
        <div className="meta">
          <span className="meta-item">Client {ticket.client?.name ?? ticket.clientId}</span>
          <span className="meta-item">
            Equipement {ticket.equipment?.serialNumber ?? ticket.equipmentId ?? "Non precise"}
          </span>
          <span className="meta-item">
            Cree le {new Date(ticket.createdAt).toLocaleString("fr-FR")}
          </span>
        </div>
      </article>

      <section className="card">
        <TicketStatusForm ticketId={ticket.id} currentStatus={ticket.status} />
        <div style={{ marginTop: 12 }}>
          <TicketEscalateForm ticketId={ticket.id} accessToken={accessToken} />
        </div>
      </section>

      <section className="card">
        <h3>Historique des evenements</h3>
        {auditEvents.length === 0 ? (
          <p className="empty-state">Aucun evenement audite pour ce ticket.</p>
        ) : (
          <div className="timeline">
            {auditEvents.map((event) => (
              <article className="timeline-item" key={`${event.at}-${event.action}`}>
                <p className="timeline-title">{event.action}</p>
                <p className="timeline-date">{new Date(event.at).toLocaleString("fr-FR")}</p>
                {event.details ? (
                  <pre className="timeline-details">{JSON.stringify(event.details, null, 2)}</pre>
                ) : null}
              </article>
            ))}
          </div>
        )}
      </section>
    </main>
  );
}
