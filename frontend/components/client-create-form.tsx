"use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import { postCatalogClientBrowser } from "../lib/api";

export function ClientCreateForm() {
  const router = useRouter();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    const name = String(formData.get("name") ?? "").trim();
    const email = String(formData.get("email") ?? "").trim();
    const phone = String(formData.get("phone") ?? "").trim();

    if (!name) {
      setError("Le nom du client est obligatoire.");
      return;
    }
    if (!email) {
      setError("L'email du client est obligatoire pour recevoir les notifications (tickets, maintenance).");
      return;
    }

    setIsSubmitting(true);
    setError(null);
    try {
      const created = await postCatalogClientBrowser({
        name,
        email,
        phone: phone || undefined
      });
      router.push(`/tickets/new?clientId=${encodeURIComponent(created.id)}`);
      router.refresh();
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : "Erreur creation client");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <form className="form" onSubmit={onSubmit}>
      <div className="form-grid">
        <label className="field full">
          <span>Nom du client</span>
          <input name="name" required placeholder="Ex: Gamma Consulting" />
        </label>

        <label className="field">
          <span>E-mail (notifications)</span>
          <input name="email" type="email" required placeholder="contact@exemple.com" />
        </label>

        <label className="field">
          <span>Telephone (optionnel)</span>
          <input name="phone" placeholder="+33 6 12 34 56 78" />
        </label>
      </div>

      {error ? <p className="error">{error}</p> : null}

      <button className="button" type="submit" disabled={isSubmitting}>
        {isSubmitting ? "Creation..." : "Creer le client"}
      </button>
    </form>
  );
}

