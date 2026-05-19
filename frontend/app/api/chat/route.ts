import { NextResponse } from "next/server";

/**
 * Chatbot Upsilon — propulse par Claude Haiku (Anthropic).
 * Le modele recoit un prompt systeme decrivant la plateforme TicketFlow,
 * ainsi qu un apercu temps reel de l etat de la plateforme.
 */

type ChatBody = {
  message?: string;
};

const ANTHROPIC_API_URL = "https://api.anthropic.com/v1/messages";
const MODEL = "claude-haiku-4-5-20251001";
const MAX_TOKENS = 800;

function apiBase(): string {
  return (
    process.env.API_BASE_URL ??
    process.env.NEXT_PUBLIC_API_BASE_URL ??
    "http://localhost:3001/api"
  );
}

/**
 * Recupere un apercu des KPI de la plateforme pour donner du contexte
 * au modele (tickets ouverts, contrats actifs, maintenances, etc.).
 * Si l appel echoue, on continue sans contexte (le chatbot reste utilisable).
 */
async function getPlatformSummary(): Promise<string | null> {
  try {
    const res = await fetch(`${apiBase()}/reports/export/summary.json`, {
      cache: "no-store"
    });
    if (!res.ok) {
      return null;
    }
    const data = (await res.json()) as {
      tickets?: { total?: number; open?: number; closed?: number };
      contracts?: { total?: number; active?: number; expired?: number };
      maintenance?: { total?: number; done?: number; pending?: number };
    };
    const t = data.tickets;
    const c = data.contracts;
    const m = data.maintenance;
    if (!t && !c && !m) {
      return null;
    }
    return [
      `Tickets : total ${t?.total ?? 0}, ouverts ${t?.open ?? 0}, clotures ${t?.closed ?? 0}.`,
      `Contrats : total ${c?.total ?? 0}, actifs ${c?.active ?? 0}, expires ${c?.expired ?? 0}.`,
      `Maintenances : total ${m?.total ?? 0}, terminees ${m?.done ?? 0}, en attente ${m?.pending ?? 0}.`
    ].join(" ");
  } catch {
    return null;
  }
}

function buildSystemPrompt(platformSummary: string | null): string {
  const today = new Date().toLocaleDateString("fr-FR");
  return [
    "Tu es l'assistant virtuel de la plateforme TicketFlow editee par Upsilon Business Solutions.",
    "Ton role : aider les utilisateurs (administrateurs, ingenieurs, commerciaux, clients) a comprendre et utiliser la plateforme.",
    "",
    "DOMAINE FONCTIONNEL DE TICKETFLOW :",
    "- Tickets : creation, suivi, priorisation P1/P2/P3 (selon impact x urgence), assignation a un ingenieur, escalade, cloture.",
    "- SLA et GTI : engagements contractuels de prise en charge (GTI) et de resolution (SLA). Sondes automatiques toutes les 5 min, alertes a 2h avant echeance.",
    "  Delais standards : P1 = GTI 30 min / SLA 2h ; P2 = 1h / 5h ; P3 = 2h / 8h.",
    "- Contrats : enregistrement, dates de validite, renouvellement, etats ACTIF / EXPIRE.",
    "- Maintenance : interventions planifiees, statut PLANNED / IN_PROGRESS / DONE, notification client a la cloture.",
    "- Rapports : KPI dashboard, exports CSV/JSON (tickets, contrats, maintenances, indicateurs SLA).",
    "- Notifications : alertes SLA, escalades, mails automatiques aux clients via SMTP (Brevo ou Gmail).",
    "- Roles : SUPER_ADMIN (tout), ENGINEER (operationnel), COMMERCIAL (contrats), CLIENT (vue restreinte a son perimetre).",
    "",
    platformSummary ? `ETAT ACTUEL DE LA PLATEFORME (${today}) : ${platformSummary}` : "",
    "",
    "REGLES DE REPONSE :",
    "- Reponds en francais, ton professionnel mais accessible.",
    "- Sois concis : 2 a 5 phrases en moyenne, sauf si la question demande une procedure detaillee.",
    "- Pour une procedure dans l'app, donne les etapes concretes (ex : 'Aller dans Tickets > cliquer Nouveau ticket > remplir le formulaire').",
    "- N'invente jamais de chiffres, de noms d'utilisateur ou de fonctionnalites qui n'existent pas dans la liste ci-dessus.",
    "- Si tu ne sais pas, dis-le honnetement et propose un endroit ou trouver l'information (par exemple : 'Cette information est dans la page Rapports' ou 'Contacter l'administrateur').",
    "- Pour les questions purement techniques generales (programmation, cloud, etc.) qui sortent du cadre TicketFlow, reponds brievement puis recentre sur la plateforme.",
    "- N'utilise jamais d'emojis."
  ]
    .filter(Boolean)
    .join("\n");
}

/** Appel a l API Anthropic. Retourne le texte de la reponse ou null en cas d echec. */
async function callClaude(systemPrompt: string, userMessage: string, apiKey: string): Promise<string | null> {
  try {
    const res = await fetch(ANTHROPIC_API_URL, {
      method: "POST",
      headers: {
        "x-api-key": apiKey,
        "anthropic-version": "2023-06-01",
        "content-type": "application/json"
      },
      body: JSON.stringify({
        model: MODEL,
        max_tokens: MAX_TOKENS,
        system: systemPrompt,
        messages: [{ role: "user", content: userMessage }]
      })
    });

    if (!res.ok) {
      const errorText = await res.text().catch(() => "");
      console.error(`[chat] Anthropic API ${res.status} : ${errorText.slice(0, 300)}`);
      return null;
    }

    const data = (await res.json()) as {
      content?: Array<{ type: string; text?: string }>;
    };
    const textBlock = data.content?.find((c) => c.type === "text" && c.text);
    return textBlock?.text?.trim() ?? null;
  } catch (error) {
    console.error("[chat] Erreur reseau Anthropic :", (error as Error).message);
    return null;
  }
}

export async function POST(request: Request) {
  let body: ChatBody;
  try {
    body = (await request.json()) as ChatBody;
  } catch {
    return NextResponse.json({ reply: "Message invalide." }, { status: 400 });
  }

  const message = String(body.message ?? "").trim();
  if (!message) {
    return NextResponse.json({
      reply: "Bonjour ! Pose-moi une question sur la plateforme TicketFlow (tickets, contrats, SLA, maintenance) et je t'aide."
    });
  }

  const apiKey = process.env.ANTHROPIC_API_KEY?.trim();
  if (!apiKey) {
    console.warn("[chat] ANTHROPIC_API_KEY absent du .env — chatbot en mode degrade.");
    return NextResponse.json({
      reply:
        "L'assistant IA n'est pas configure (cle API manquante cote serveur). Contactez l'administrateur de la plateforme."
    });
  }

  const summary = await getPlatformSummary();
  const systemPrompt = buildSystemPrompt(summary);
  const reply = await callClaude(systemPrompt, message, apiKey);

  if (!reply) {
    return NextResponse.json({
      reply:
        "Le service IA est temporairement indisponible. Veuillez reessayer dans quelques instants. Si le probleme persiste, contactez l'administrateur."
    });
  }

  return NextResponse.json({ reply });
}
