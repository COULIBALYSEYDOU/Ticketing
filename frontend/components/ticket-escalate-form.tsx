"use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import { escalateTicket } from "../lib/api";
import { revalidateAppCache } from "../lib/revalidate-app";

type TicketEscalateFormProps = {
  ticketId: string;
  accessToken?: string;
};

export function TicketEscalateForm({ ticketId, accessToken }: TicketEscalateFormProps) {
  const router = useRouter();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!accessToken) {
      setError("Connexion requise pour escalader un ticket.");
      return;
    }

    const formData = new FormData(event.currentTarget);
    const reason = String(formData.get("reason") ?? "").trim();

    setIsSubmitting(true);
    setError(null);
    try {
      await escalateTicket(accessToken, ticketId, reason || undefined);
      await revalidateAppCache("/tickets", `/tickets/${ticketId}`);
      router.refresh();
      (event.currentTarget as HTMLFormElement).reset();
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : "Erreur d escalation");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <form className="inline-form" onSubmit={onSubmit}>
      <label className="field">
        <span>Motif d escalation</span>
        <input name="reason" placeholder="Ex: intervention niveau 2 requise" />
      </label>
      {error ? <p className="error">{error}</p> : null}
      <button className="button secondary" type="submit" disabled={isSubmitting}>
        {isSubmitting ? "Escalade..." : "Escalader le ticket"}
      </button>
    </form>
  );
}
