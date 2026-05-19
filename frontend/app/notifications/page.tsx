import Link from "next/link";
import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import {
  getMe,
  getNotifications,
  getTicketsAtRiskWithToken,
  markNotificationReadWithToken,
  markNotificationUnreadWithToken
} from "../../lib/api";
import { NotificationEvent } from "../../lib/ticket-types";

export const dynamic = "force-dynamic";

type NotificationsPageProps = {
  searchParams?:
    | { type?: string; search?: string; warningMinutes?: string; includeRead?: string; view?: string }
    | Promise<{ type?: string; search?: string; warningMinutes?: string; includeRead?: string; view?: string }>;
};

function getNotificationTone(type: NotificationEvent["type"]): "critical" | "warning" | "ok" | "default" {
  if (type === "SLA_OVERDUE" || type === "TICKET_ESCALATION") {
    return "critical";
  }
  if (type === "SLA_AT_RISK") {
    return "warning";
  }
  if (type === "MAINTENANCE_DONE") {
    return "ok";
  }
  return "default";
}

function getNotificationBadge(type: NotificationEvent["type"]): string {
  const tone = getNotificationTone(type);
  if (tone === "critical") {
    return "CRITIQUE";
  }
  if (tone === "warning") {
    return "VIGILANCE";
  }
  if (tone === "ok") {
    return "OK";
  }
  return "INFO";
}

function getNotificationPriority(type: NotificationEvent["type"]): number {
  const tone = getNotificationTone(type);
  if (tone === "critical") {
    return 0;
  }
  if (tone === "warning") {
    return 1;
  }
  if (tone === "ok") {
    return 2;
  }
  return 3;
}

function getNotificationTicketId(notification: NotificationEvent): string | null {
  const raw = notification.metadata?.ticketId;
  if (typeof raw !== "string") {
    return null;
  }
  const ticketId = raw.trim();
  if (!ticketId) {
    return null;
  }
  return ticketId;
}

function getNotificationSourceIds(notification: NotificationEvent): string[] {
  if (Array.isArray(notification.sourceIds) && notification.sourceIds.length > 0) {
    return notification.sourceIds.filter((id): id is string => typeof id === "string" && id.length > 0);
  }
  return [notification.id];
}

export default async function NotificationsPage({ searchParams }: NotificationsPageProps) {
  const cookieStore = await cookies();
  const accessToken = cookieStore.get("tf_access_token")?.value;
  if (!accessToken) {
    redirect("/login");
  }
  const requiredAccessToken = accessToken;

  let authError: string | null = null;
  try {
    await getMe(accessToken);
  } catch (error) {
    authError =
      error instanceof Error
        ? error.message
        : "Session invalide : nouvelle connexion requise pour afficher les notifications.";
  }
  const paramsPromise = searchParams as Promise<{
    type?: string;
    search?: string;
    warningMinutes?: string;
    includeRead?: string;
    view?: string;
  }>;
  const params =
    searchParams && typeof paramsPromise.then === "function"
      ? await paramsPromise
      : (searchParams as
          | { type?: string; search?: string; warningMinutes?: string; includeRead?: string; view?: string }
          | undefined);
  const parsedWarning = Number.parseInt(params?.warningMinutes ?? "120", 10);
  const warningMinutes = Number.isNaN(parsedWarning) ? 120 : Math.min(Math.max(parsedWarning, 5), 1440);
  const selectedType = params?.type ?? "";
  const includeRead = params?.includeRead === "1";
  const detailView = params?.view === "detail";
  const grouped = !detailView;
  let slaProbeCount: number | null = null;

  let notifications: NotificationEvent[] = [];
  let loadError: string | null = null;
  if (!authError) {
    try {
      if (selectedType === "SLA_AT_RISK" || selectedType === "SLA_OVERDUE") {
        // Force une passe de detection SLA pour produire/mettre a jour les notifications proactives.
        const probe = await getTicketsAtRiskWithToken(accessToken, 50, warningMinutes);
        slaProbeCount = probe.totalAtRisk;
      }
      notifications = await getNotifications(accessToken, {
        type: params?.type,
        search: params?.search,
        includeRead,
        grouped
      });
    } catch (error) {
      loadError = error instanceof Error ? error.message : "Impossible de charger les notifications pour le moment.";
    }
  }

  const sortedNotifications = [...notifications].sort((a, b) => {
    const priorityDiff = getNotificationPriority(a.type) - getNotificationPriority(b.type);
    if (priorityDiff !== 0) {
      return priorityDiff;
    }
    return new Date(b.at).getTime() - new Date(a.at).getTime();
  });
  const unreadNotificationIds = sortedNotifications
    .filter((notification) => !notification.isRead)
    .flatMap((notification) => getNotificationSourceIds(notification));

  async function markAsReadAction(formData: FormData) {
    "use server";
    const notificationId = formData.get("notificationId");
    if (typeof notificationId !== "string" || notificationId.length === 0) {
      return;
    }
    const notificationIds = notificationId.split(",").filter((id) => id.length > 0);
    await markNotificationReadWithToken(requiredAccessToken, notificationIds);
    revalidatePath("/notifications");
  }

  async function markAsUnreadAction(formData: FormData) {
    "use server";
    const notificationId = formData.get("notificationId");
    if (typeof notificationId !== "string" || notificationId.length === 0) {
      return;
    }
    const notificationIds = notificationId.split(",").filter((id) => id.length > 0);
    await markNotificationUnreadWithToken(requiredAccessToken, notificationIds);
    revalidatePath("/notifications");
  }

  async function markAllAsReadAction() {
    "use server";
    if (unreadNotificationIds.length === 0) {
      return;
    }
    await markNotificationReadWithToken(requiredAccessToken, unreadNotificationIds);
    revalidatePath("/notifications");
  }

  return (
    <main className="container">
      <div className="page-header">
        <div>
          <h1>Notifications</h1>
          <p>Centre d alertes metier de la plateforme.</p>
          <p className="ticket-dashboard-hint" style={{ marginTop: 8 }}>
            Les alertes SLA sont aussi generees en arriere-plan (cron serveur). Les notifications lues sont
            memorisees par utilisateur connecte. Compte CLIENT : alertes filtrees par le client rattache au
            compte (prioritaire) ou, a defaut, par email identique au client catalogue.
          </p>
        </div>
        <Link className="button ghost" href="/">
          Retour accueil
        </Link>
      </div>

      <section className="card">
        <form className="filter-row" method="GET">
          <label className="field">
            <span>Type</span>
            <select name="type" defaultValue={params?.type ?? ""}>
              <option value="">Tous</option>
              <option value="TICKET_ESCALATION">TICKET_ESCALATION</option>
              <option value="MAINTENANCE_DONE">MAINTENANCE_DONE</option>
              <option value="SLA_AT_RISK">SLA_AT_RISK</option>
              <option value="SLA_OVERDUE">SLA_OVERDUE</option>
            </select>
          </label>
          <label className="field">
            <span>Seuil pre-alerte (min)</span>
            <input type="number" min={5} max={1440} name="warningMinutes" defaultValue={warningMinutes} />
          </label>
          <label className="field">
            <span>Recherche</span>
            <input name="search" defaultValue={params?.search ?? ""} placeholder="mot-cle..." />
          </label>
          <label className="field">
            <span>Afficher les lues</span>
            <select name="includeRead" defaultValue={includeRead ? "1" : "0"}>
              <option value="0">Non</option>
              <option value="1">Oui</option>
            </select>
          </label>
          <label className="field">
            <span>Vue</span>
            <select name="view" defaultValue={detailView ? "detail" : "compact"}>
              <option value="compact">Compacte (regroupee)</option>
              <option value="detail">Detaillee (ligne par ligne)</option>
            </select>
          </label>
          <button className="button" type="submit">
            Filtrer
          </button>
        </form>
      </section>

      <section className="card">
        {authError ? <p className="error">{authError}</p> : null}
        {loadError ? <p className="error">{loadError}</p> : null}
        {unreadNotificationIds.length > 0 ? (
          <form action={markAllAsReadAction} style={{ marginBottom: 10 }}>
            <button className="button ghost" type="submit">
              Tout marquer comme lu ({unreadNotificationIds.length})
            </button>
          </form>
        ) : null}
        {!loadError ? (
          <p className="ticket-dashboard-hint" style={{ marginBottom: 10 }}>
            {detailView
              ? "Vue detaillee: chaque evenement du journal est affiche separement."
              : "Vue compacte: les alertes repetees par ticket et type sont regroupees."}
          </p>
        ) : null}
        {(selectedType === "SLA_AT_RISK" || selectedType === "SLA_OVERDUE") && !loadError ? (
          <p className="ticket-dashboard-hint" style={{ marginBottom: 10 }}>
            Detection SLA executee avec un seuil de {warningMinutes} min. Tickets a risque detectes actuellement:{" "}
            {slaProbeCount ?? 0}.
          </p>
        ) : null}
        {sortedNotifications.length === 0 ? (
          <p className="empty-state">Aucune notification pour ce filtre.</p>
        ) : (
          <div className="timeline">
            {sortedNotifications.map((notification) => {
              const ticketId = getNotificationTicketId(notification);
              return (
                <article
                  key={`${notification.id}-${notification.at}`}
                  className={`timeline-item timeline-item-${getNotificationTone(notification.type)}`}
                >
                  <div className="timeline-head">
                    <p className={`timeline-title timeline-title-${getNotificationTone(notification.type)}`}>
                      {notification.type}
                    </p>
                    <span className={`timeline-badge timeline-badge-${getNotificationTone(notification.type)}`}>
                      {getNotificationBadge(notification.type)}
                    </span>
                  </div>
                  {(notification.repeatCount ?? 1) > 1 ? (
                    <p className="ticket-dashboard-hint" style={{ margin: "4px 0 0" }}>
                      Regroupee: {notification.repeatCount} alertes similaires.
                    </p>
                  ) : null}
                  <p>{notification.message}</p>
                  {ticketId ? (
                    <p style={{ margin: "6px 0 0" }}>
                      <Link href={`/tickets/${ticketId}?from=notifications`} className="button ghost">
                        Ouvrir le ticket
                      </Link>
                    </p>
                  ) : null}
                  {!notification.isRead ? (
                    <form action={markAsReadAction} style={{ marginTop: 6 }}>
                      <input
                        type="hidden"
                        name="notificationId"
                        value={getNotificationSourceIds(notification).join(",")}
                      />
                      <button className="button ghost" type="submit">
                        Marquer comme lu
                      </button>
                    </form>
                  ) : null}
                  {notification.isRead ? (
                    <form action={markAsUnreadAction} style={{ marginTop: 6 }}>
                      <input
                        type="hidden"
                        name="notificationId"
                        value={getNotificationSourceIds(notification).join(",")}
                      />
                      <button className="button ghost" type="submit">
                        Marquer non lu
                      </button>
                    </form>
                  ) : null}
                  {notification.metadata ? (
                    <pre className="timeline-details">{JSON.stringify(notification.metadata, null, 2)}</pre>
                  ) : null}
                  <p className="timeline-date">{new Date(notification.at).toLocaleString("fr-FR")}</p>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </main>
  );
}
