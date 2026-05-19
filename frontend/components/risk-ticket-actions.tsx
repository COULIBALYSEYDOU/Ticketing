"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { assignTicketEngineer, escalateTicket } from "../lib/api";
import { revalidateAppCache } from "../lib/revalidate-app";
import { EngineerOption } from "../lib/ticket-types";

type RiskTicketActionsProps = {
  ticketId: string;
  accessToken?: string;
  engineers: EngineerOption[];
};

export function RiskTicketActions({ ticketId, accessToken, engineers }: RiskTicketActionsProps) {
  const router = useRouter();
  const [mounted, setMounted] = useState(false);
  const [isEscalating, setIsEscalating] = useState(false);
  const [isAssigning, setIsAssigning] = useState(false);
  const [assignedEngineerQuery, setAssignedEngineerQuery] = useState("");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setMounted(true);
  }, []);

  function resolveEngineerId(query: string): string | null {
    const normalized = query.trim().toLowerCase();
    if (!normalized) {
      return null;
    }
    const exact = engineers.find(
      (engineer) =>
        engineer.fullName.toLowerCase() === normalized || engineer.email.toLowerCase() === normalized
    );
    if (exact) {
      return exact.id;
    }
    const partialMatches = engineers.filter(
      (engineer) =>
        engineer.fullName.toLowerCase().includes(normalized) ||
        engineer.email.toLowerCase().includes(normalized)
    );
    if (partialMatches.length === 1) {
      return partialMatches[0].id;
    }
    return null;
  }

  async function handleEscalate() {
    if (!accessToken || isEscalating) {
      return;
    }
    setIsEscalating(true);
    setError(null);
    try {
      await escalateTicket(accessToken, ticketId, "Escalade rapide depuis widget SLA");
      await revalidateAppCache("/dashboard", "/tickets", `/tickets/${ticketId}`);
      router.refresh();
    } catch (error) {
      setError(error instanceof Error ? error.message : "Echec de l'escalade.");
    } finally {
      setIsEscalating(false);
    }
  }

  async function handleAssign() {
    if (!accessToken || isAssigning || !assignedEngineerQuery.trim()) {
      return;
    }
    const resolvedId = resolveEngineerId(assignedEngineerQuery);
    if (!resolvedId) {
      setError("Ingenieur introuvable ou ambigu. Saisissez un nom/email plus precis.");
      return;
    }
    setIsAssigning(true);
    setError(null);
    try {
      await assignTicketEngineer(accessToken, ticketId, resolvedId);
      await revalidateAppCache("/dashboard", "/tickets", `/tickets/${ticketId}`);
      router.refresh();
    } catch (error) {
      setError(error instanceof Error ? error.message : "Echec de l'assignation.");
    } finally {
      setIsAssigning(false);
    }
  }

  return (
    <div style={{ display: "flex", gap: 8, marginTop: 8, flexWrap: "wrap" }}>
      <Link href={`/tickets/${ticketId}`} className="button ghost">
        Ouvrir
      </Link>
      <input
        list={`engineers-${ticketId}`}
        value={assignedEngineerQuery}
        onChange={(event) => setAssignedEngineerQuery(event.target.value)}
        className="tickets-filter-input"
        style={{ minWidth: 180 }}
        placeholder="Nom ou email ingenieur"
      />
      <datalist id={`engineers-${ticketId}`}>
        {engineers.map((engineer) => (
          <option key={engineer.id} value={engineer.fullName}>{`${engineer.fullName} — ${engineer.email}`}</option>
        ))}
      </datalist>
      <button
        type="button"
        className="button ghost"
        onClick={handleAssign}
        disabled={!mounted || !accessToken || isAssigning || !assignedEngineerQuery.trim()}
      >
        {isAssigning ? "Assignation..." : "Assigner"}
      </button>
      <button
        type="button"
        className="button secondary"
        onClick={handleEscalate}
        disabled={!accessToken || isEscalating}
      >
        {isEscalating ? "Escalade..." : "Escalader"}
      </button>
      {error ? (
        <span className="error" style={{ width: "100%", marginTop: 4 }}>
          {error}
        </span>
      ) : null}
    </div>
  );
}
