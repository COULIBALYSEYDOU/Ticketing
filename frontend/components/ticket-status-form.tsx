"use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import { revalidateAppCache } from "../lib/revalidate-app";
import { ticketStatuses, TicketStatus } from "../lib/ticket-types";

type TicketStatusFormProps = {
  ticketId: string;
  currentStatus: TicketStatus;
};

export function TicketStatusForm({ ticketId, currentStatus }: TicketStatusFormProps) {
  const router = useRouter();
  const [status, setStatus] = useState<TicketStatus>(currentStatus);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setIsSubmitting(true);
    setError(null);

    try {
      const res = await fetch(`/api/tickets/${ticketId}/status`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status })
      });
      if (!res.ok) {
        const errText = await res.text();
        let msg = errText;
        try {
          const parsed = JSON.parse(errText) as { message?: string };
          if (parsed.message) msg = String(parsed.message);
        } catch {
          /* keep raw */
        }
        throw new Error(msg || `Erreur ${res.status}`);
      }
      await revalidateAppCache("/tickets", `/tickets/${ticketId}`);
      router.refresh();
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : "Erreur inattendue");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <form className="inline-form" onSubmit={handleSubmit}>
      <label className="field">
        <span>Changer le statut</span>
        <select value={status} onChange={(event) => setStatus(event.target.value as TicketStatus)}>
          {ticketStatuses.map((statusOption) => (
            <option key={statusOption} value={statusOption}>
              {statusOption}
            </option>
          ))}
        </select>
      </label>
      <button className="button" type="submit" disabled={isSubmitting}>
        {isSubmitting ? "Mise a jour..." : "Mettre a jour"}
      </button>
      {error ? <p className="error">{error}</p> : null}
    </form>
  );
}
