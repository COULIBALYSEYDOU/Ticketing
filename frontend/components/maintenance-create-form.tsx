"use client";

import { FormEvent, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { getCatalogClientsBrowser, getCatalogEquipmentsBrowser, postMaintenanceBrowser } from "../lib/api";
import { revalidateAppCache } from "../lib/revalidate-app";
import { ClientOption, EquipmentOption, maintenanceTypes, MaintenanceType } from "../lib/ticket-types";

type MaintenanceCreateFormProps = {
  /** Compte CLIENT : pas d'assignation utilisateur côté formulaire. */
  hideStaffFields?: boolean;
};

export function MaintenanceCreateForm({ hideStaffFields = false }: MaintenanceCreateFormProps) {
  const router = useRouter();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [clients, setClients] = useState<ClientOption[]>([]);
  const [equipments, setEquipments] = useState<EquipmentOption[]>([]);
  const [selectedClientId, setSelectedClientId] = useState("");

  useEffect(() => {
    async function loadClients() {
      try {
        const loaded = await getCatalogClientsBrowser();
        setClients(loaded);
        if (loaded[0]) {
          setSelectedClientId(loaded[0].id);
        }
      } catch (e) {
        setError(e instanceof Error ? e.message : "Chargement clients impossible");
      }
    }
    loadClients();
  }, []);

  useEffect(() => {
    async function loadEquipments() {
      if (!selectedClientId) {
        setEquipments([]);
        return;
      }
      try {
        setEquipments(await getCatalogEquipmentsBrowser(selectedClientId));
      } catch (e) {
        setError(e instanceof Error ? e.message : "Chargement equipements impossible");
      }
    }
    loadEquipments();
  }, [selectedClientId]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    const type = String(formData.get("type") ?? "PREVENTIVE") as MaintenanceType;
    const scheduledAt = String(formData.get("scheduledAt") ?? "").trim();
    const clientId = String(formData.get("clientId") ?? selectedClientId).trim();
    const equipmentId = String(formData.get("equipmentId") ?? "").trim();
    const assignedUserId = String(formData.get("assignedUserId") ?? "").trim();
    const reportPdfUrl = String(formData.get("reportPdfUrl") ?? "").trim();

    if (!scheduledAt || !clientId) {
      setError("Date planifiee et client sont obligatoires.");
      return;
    }

    setIsSubmitting(true);
    setError(null);
    try {
      const created = await postMaintenanceBrowser({
        type,
        scheduledAt,
        clientId,
        equipmentId: equipmentId || undefined,
        assignedUserId: assignedUserId || undefined,
        reportPdfUrl: reportPdfUrl || undefined
      });
      await revalidateAppCache("/maintenance", `/maintenance/${created.id}`);
      router.push(`/maintenance/${created.id}`);
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Erreur creation maintenance");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <form className="form" onSubmit={handleSubmit}>
      <div className="form-grid">
        <label className="field">
          <span>Type</span>
          <select name="type" defaultValue="PREVENTIVE">
            {maintenanceTypes.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          <span>Date planifiee</span>
          <input name="scheduledAt" type="datetime-local" required />
        </label>
        <label className="field full">
          <span>Client</span>
          <select
            name="clientId"
            value={selectedClientId}
            onChange={(e) => setSelectedClientId(e.target.value)}
            required
          >
            {clients.length === 0 ? <option value="">Aucun client</option> : null}
            {clients.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          <span>Equipement (optionnel)</span>
          <select name="equipmentId" defaultValue="">
            <option value="">Aucun</option>
            {equipments.map((eq) => (
              <option key={eq.id} value={eq.id}>
                {eq.serialNumber} {eq.label ? `- ${eq.label}` : ""}
              </option>
            ))}
          </select>
        </label>
        {hideStaffFields ? null : (
          <label className="field">
            <span>Utilisateur assigne (optionnel)</span>
            <input name="assignedUserId" placeholder="UUID ingenieur" />
          </label>
        )}
        <label className="field full">
          <span>Lien rapport PDF (optionnel)</span>
          <input name="reportPdfUrl" type="url" placeholder="https://..." />
        </label>
      </div>
      {error ? <p className="error">{error}</p> : null}
      <button className="button" type="submit" disabled={isSubmitting}>
        {isSubmitting ? "Creation..." : "Creer la maintenance"}
      </button>
    </form>
  );
}
