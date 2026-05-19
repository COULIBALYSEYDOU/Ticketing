import { Injectable, Logger, OnModuleInit } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import * as nodemailer from "nodemailer";
import type { SentMessageInfo, Transporter } from "nodemailer";

@Injectable()
export class MailService implements OnModuleInit {
  private readonly logger = new Logger(MailService.name);

  constructor(private readonly config: ConfigService) {}

  onModuleInit() {
    const host = this.config.get<string>("SMTP_HOST")?.trim();
    if (!host) {
      this.logger.warn(
        "SMTP_HOST absent ou vide : aucun envoi SMTP reel (logs [mail sans SMTP] uniquement). " +
          "Definir SMTP_HOST (et SMTP_PORT, MAIL_FROM, etc.) dans le fichier .env a la racine du depot " +
          "ou dans backend/.env — attention : une ligne SMTP_HOST= vide dans le premier fichier charge " +
          "empeche les autres fichiers de la remplacer. Redemarrer le backend apres modification."
      );
    } else {
      this.logger.log(`SMTP configure (hote=${host}).`);
      void this.verifySmtpAtStartup();
    }
  }

  /** Verifie auth / TLS une fois au demarrage (Gmail refuse souvent sans mot de passe d'application). */
  private async verifySmtpAtStartup() {
    const transporter = this.getTransporter();
    if (!transporter) {
      return;
    }
    const host = this.config.get<string>("SMTP_HOST")?.trim();
    const port = this.config.get<string>("SMTP_PORT")?.trim() ?? "587";
    const user = this.config.get<string>("SMTP_USER")?.trim();
    try {
      await transporter.verify();
      this.logger.log(
        `[SMTP VERIFY] ✅ Connexion ${host}:${port} (user=${user ?? "anonyme"}) acceptee — les envois devraient fonctionner.`
      );
    } catch (error) {
      const err = error as Error & { responseCode?: number; command?: string; code?: string };
      this.logger.error(
        `[SMTP VERIFY] ❌ ECHEC connexion ${host}:${port} (user=${user ?? "anonyme"}). ` +
          `Les envois VONT echouer. ${err.message}` +
          (err.code ? ` code=${err.code}` : "") +
          (err.responseCode != null ? ` smtpCode=${err.responseCode}` : "")
      );
      // Aide ciblee selon le type d erreur
      if (err.responseCode === 535 || /username and password not accepted/i.test(err.message)) {
        this.logger.error(
          `[SMTP VERIFY] 💡 Gmail rejette l'authentification : utilise un MOT DE PASSE D'APPLICATION (16 caracteres) ` +
            `genere sur https://myaccount.google.com/apppasswords (2FA obligatoire), pas ton mot de passe Gmail normal.`
        );
      }
      if (err.code === "ECONNREFUSED" || err.code === "ETIMEDOUT") {
        this.logger.error(
          `[SMTP VERIFY] 💡 Connexion impossible : verifie SMTP_HOST/SMTP_PORT. ` +
            `Gmail = smtp.gmail.com:587 (STARTTLS) ou :465 (SSL). Mailpit local = 127.0.0.1:1025.`
        );
      }
    }
  }

  /**
   * Endpoint de test : envoie un mail factice au destinataire fourni
   * pour valider la config SMTP en prod sans avoir a creer un ticket.
   */
  async sendTestEmail(to: string): Promise<{ ok: boolean; messageId?: string; error?: string }> {
    const transporter = this.getTransporter();
    if (!transporter) {
      return { ok: false, error: "SMTP non configure (SMTP_HOST manquant dans .env)" };
    }
    const from = this.config.get<string>("MAIL_FROM")?.trim() || "TicketFlow <noreply@ticketflow.local>";
    try {
      this.logger.log(`[MAIL TEST] Tentative envoi vers ${to}`);
      const info = await transporter.sendMail({
        from,
        to,
        subject: "[TicketFlow] Test de configuration SMTP",
        text:
          "Si tu lis ce message, la configuration SMTP de TicketFlow fonctionne correctement.\n\n" +
          `Envoye depuis : ${from}\nVers : ${to}\nDate : ${new Date().toISOString()}`
      });
      this.logger.log(`[MAIL TEST] ✅ SUCCES — messageId=${info.messageId} response="${info.response}"`);
      return { ok: true, messageId: info.messageId };
    } catch (error) {
      const err = error as Error & { responseCode?: number; code?: string; response?: string };
      this.logger.error(`[MAIL TEST] ❌ ECHEC : ${err.message}`);
      return {
        ok: false,
        error:
          `${err.message}` +
          (err.code ? ` (code=${err.code})` : "") +
          (err.responseCode != null ? ` (smtp=${err.responseCode})` : "") +
          (err.response ? ` — ${String(err.response).slice(0, 200)}` : "")
      };
    }
  }

  private getTransporter(): Transporter | null {
    const host = this.config.get<string>("SMTP_HOST")?.trim();
    if (!host) {
      return null;
    }
    const port = Number(this.config.get<string>("SMTP_PORT") ?? "587");
    const user = this.config.get<string>("SMTP_USER")?.trim();
    const pass = this.config.get<string>("SMTP_PASS") ?? "";
    const secure = this.config.get<string>("SMTP_SECURE") === "true";
    const hostLower = host.toLowerCase();
    const gmailLike = hostLower.includes("gmail.com") || hostLower.includes("googlemail.com");
    return nodemailer.createTransport({
      host,
      port,
      secure,
      ...(gmailLike && !secure ? { requireTLS: true } : {}),
      auth: user ? { user, pass: pass || "" } : undefined
    });
  }

  /**
   * Destinataire principal = email catalogue client si present.
   * MAIL_NOTIFY_TO sert de repli si pas d'email client, sinon en BCC (copie interne) si different du client.
   */
  private resolveClientNotifyRecipients(clientEmail?: string | null): { to: string | null; bcc?: string } {
    const client = clientEmail?.trim() || null;
    const notify = this.config.get<string>("MAIL_NOTIFY_TO")?.trim() || null;
    if (client) {
      const bcc =
        notify && notify.toLowerCase() !== client.toLowerCase() ? notify : undefined;
      return { to: client, bcc };
    }
    return { to: notify };
  }

  /**
   * Envoie une notification de creation de ticket.
   * Sans SMTP_HOST : log uniquement (mode developpement).
   */
  async sendTicketCreated(params: {
    ticketId: string;
    title: string;
    priority: string;
    clientName: string;
    clientEmail?: string | null;
  }): Promise<SentMessageInfo | void> {
    const { to, bcc } = this.resolveClientNotifyRecipients(params.clientEmail);

    const from = this.config.get<string>("MAIL_FROM")?.trim() || "TicketFlow <noreply@ticketflow.local>";
    const subject = `[TicketFlow] Nouveau ticket — ${params.title}`;
    const text = [
      "Un nouveau ticket a ete enregistre.",
      "",
      `ID : ${params.ticketId}`,
      `Titre : ${params.title}`,
      `Priorite : ${params.priority}`,
      `Client : ${params.clientName}`,
      "",
      "Suivi et detail disponibles sur la plateforme TicketFlow."
    ].join("\n");

    const transporter = this.getTransporter();
    if (!transporter) {
      const extra = bcc ? `, BCC prevu : ${bcc}` : "";
      this.logger.log(
        `[mail sans SMTP] Destinataire prevu : ${to ?? "(aucun — email client ou MAIL_NOTIFY_TO)"}${extra}\n${subject}`
      );
      return;
    }

    if (!to) {
      this.logger.warn(
        "SMTP configure mais aucun destinataire : renseignez l'email du client (catalogue) ou MAIL_NOTIFY_TO."
      );
      return;
    }

    try {
      this.logger.log(
        `[MAIL TICKET] Tentative envoi (PAS encore confirme) : to=${to}${bcc ? ` bcc=${bcc}` : ""} from=${from}`
      );
      const info = await transporter.sendMail({ from, to, subject, text, ...(bcc ? { bcc } : {}) });
      const accepted = Array.isArray(info.accepted) ? info.accepted.join(",") : "";
      const rejected = Array.isArray(info.rejected) ? info.rejected.join(",") : "";
      this.logger.log(
        `[MAIL TICKET] ✅ SUCCES — envoye vers ${to}${bcc ? ` (bcc ${bcc})` : ""} ` +
          `messageId=${info.messageId} accepted=[${accepted}] rejected=[${rejected}] ` +
          `response="${String(info.response ?? "").slice(0, 120)}"`
      );
      if (rejected && rejected.length > 0) {
        this.logger.warn(
          `[MAIL TICKET] ⚠ Le serveur SMTP a ACCEPTE le mail mais REJETE des destinataires : ${rejected}`
        );
      }
      return info;
    } catch (error) {
      const err = error as Error & { response?: string; responseCode?: number; command?: string; code?: string };
      this.logger.error(
        `[MAIL TICKET] ❌ ECHEC ticket ${params.ticketId}: ${err.message}` +
          (err.code ? ` code=${err.code}` : "") +
          (err.responseCode != null ? ` smtpCode=${err.responseCode}` : "") +
          (err.command ? ` cmd=${err.command}` : "") +
          (err.response ? ` — reponse serveur: ${String(err.response).slice(0, 300)}` : "")
      );
    }
  }

  /**
   * Notification client lorsqu'une maintenance est marquee comme terminee (DONE).
   * Sans SMTP_HOST : log uniquement. Destinataire : MAIL_NOTIFY_TO ou email du client catalogue.
   */
  async sendMaintenanceDone(params: {
    maintenanceId: string;
    maintenanceType: string;
    clientName: string;
    clientEmail?: string | null;
    scheduledAt: string;
    performedAt?: string | null;
    reportPdfUrl?: string | null;
  }): Promise<SentMessageInfo | void> {
    const { to, bcc } = this.resolveClientNotifyRecipients(params.clientEmail);

    const from = this.config.get<string>("MAIL_FROM")?.trim() || "TicketFlow <noreply@ticketflow.local>";
    const subject = `[TicketFlow] Maintenance terminee — ${params.maintenanceType}`;
    const lines = [
      "Une intervention de maintenance a ete marquee comme terminee.",
      "",
      `ID maintenance : ${params.maintenanceId}`,
      `Type : ${params.maintenanceType}`,
      `Client : ${params.clientName}`,
      `Planifiee le : ${params.scheduledAt}`,
      params.performedAt ? `Realisee le : ${params.performedAt}` : "",
      params.reportPdfUrl ? `Rapport (lien) : ${params.reportPdfUrl}` : "",
      "",
      "Detail disponible sur la plateforme TicketFlow."
    ].filter(Boolean);

    const text = lines.join("\n");

    const transporter = this.getTransporter();
    if (!transporter) {
      const extra = bcc ? `, BCC prevu : ${bcc}` : "";
      this.logger.log(
        `[mail sans SMTP] Destinataire prevu : ${to ?? "(aucun — email client ou MAIL_NOTIFY_TO)"}${extra}\n${subject}`
      );
      return;
    }

    if (!to) {
      this.logger.warn(
        "SMTP configure mais aucun destinataire pour la maintenance : email client (catalogue) ou MAIL_NOTIFY_TO requis."
      );
      return;
    }

    try {
      this.logger.log(
        `[MAIL MAINTENANCE] Tentative envoi (PAS encore confirme) : to=${to}${bcc ? ` bcc=${bcc}` : ""} from=${from}`
      );
      const info = await transporter.sendMail({ from, to, subject, text, ...(bcc ? { bcc } : {}) });
      const accepted = Array.isArray(info.accepted) ? info.accepted.join(",") : "";
      const rejected = Array.isArray(info.rejected) ? info.rejected.join(",") : "";
      this.logger.log(
        `[MAIL MAINTENANCE] ✅ SUCCES — envoye vers ${to}${bcc ? ` (bcc ${bcc})` : ""} ` +
          `messageId=${info.messageId} accepted=[${accepted}] rejected=[${rejected}] ` +
          `response="${String(info.response ?? "").slice(0, 120)}"`
      );
      if (rejected && rejected.length > 0) {
        this.logger.warn(
          `[MAIL MAINTENANCE] ⚠ Le serveur SMTP a ACCEPTE le mail mais REJETE des destinataires : ${rejected}`
        );
      }
      return info;
    } catch (error) {
      const err = error as Error & { response?: string; responseCode?: number; command?: string; code?: string };
      this.logger.error(
        `[MAIL MAINTENANCE] ❌ ECHEC maintenance ${params.maintenanceId}: ${err.message}` +
          (err.code ? ` code=${err.code}` : "") +
          (err.responseCode != null ? ` smtpCode=${err.responseCode}` : "") +
          (err.command ? ` cmd=${err.command}` : "") +
          (err.response ? ` — reponse serveur: ${String(err.response).slice(0, 300)}` : "")
      );
    }
  }
}
