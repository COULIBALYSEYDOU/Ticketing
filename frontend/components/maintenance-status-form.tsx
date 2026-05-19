"use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import { revalidateAppCache } from "../lib/revalidate-app";
import { maintenanceStatuses, Maintenance, MaintenanceStatus } from "../lib/ticket-types";

type MaintenanceStatusFormProps = {
  maintenance: Maintenance;
};

export function MaintenanceStatusForm({ maintenance }: MaintenanceStatusFormProps) {
  const router = useRouter();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    const status = String(formData.get("status") ?? maintenance.status) as MaintenanceStatus;
    const performedAt = String(formData.get("performedAt") ?? "").trim();
    const reportPdfUrl = String(formData.get("reportPdfUrl") ?? "").trim();

    setIsSubmitting(true);
    setError(null);
    try {
      const res = await fetch(`/api/maintenance/${maintenance.id}/status`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          status,
          performedAt: performedAt || undefined,
          reportPdfUrl: reportPdfUrl || undefined
        })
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
      await revalidateAppCache("/maintenance", `/maintenance/${maintenance.id}`);
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Erreur mise a jour");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <form className="inline-form" onSubmit={onSubmit}>
      <label className="field">
        <span>Statut</span>
        <select name="status" defaultValue={maintenance.status}>
          {maintenanceStatuses.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
      </label>
      <label className="field">
        <span>Date de realisation (optionnel)</span>
        <input name="performedAt" type="datetime-local" />
      </label>
      <label className="field full">
        <span>Lien rapport PDF (optionnel)</span>
        <input name="reportPdfUrl" type="url" placeholder="https://..." defaultValue={maintenance.reportPdfUrl ?? ""} />
      </label>
      {error ? <p className="error">{error}</p> : null}
      <button className="button" type="submit" disabled={isSubmitting}>
        {isSubmitting ? "Mise a jour..." : "Mettre a jour le statut"}
      </button>
    </form>
  );
}
