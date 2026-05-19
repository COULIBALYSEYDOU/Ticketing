"use client";

import { FormEvent, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { getCatalogClientsBrowser, postContractBrowser } from "../lib/api";
import { revalidateAppCache } from "../lib/revalidate-app";
import { ClientOption } from "../lib/ticket-types";

export function ContractCreateForm() {
  const router = useRouter();
  const [clients, setClients] = useState<ClientOption[]>([]);
  const [selectedClientId, setSelectedClientId] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    async function loadClients() {
      try {
        const data = await getCatalogClientsBrowser();
        setClients(data);
        if (data[0]) {
          setSelectedClientId(data[0].id);
        }
      } catch (loadError) {
        setError(loadError instanceof Error ? loadError.message : "Chargement clients impossible");
      }
    }
    loadClients();
  }, []);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    const contractNumber = String(formData.get("contractNumber") ?? "").trim();
    const validFrom = String(formData.get("validFrom") ?? "").trim();
    const validTo = String(formData.get("validTo") ?? "").trim();
    const clientId = String(formData.get("clientId") ?? selectedClientId).trim();

    if (!contractNumber || !validFrom || !validTo || !clientId) {
      setError("Tous les champs sont obligatoires.");
      return;
    }

    setIsSubmitting(true);
    setError(null);
    try {
      await postContractBrowser({ contractNumber, clientId, validFrom, validTo });
      await revalidateAppCache("/contracts");
      router.push("/contracts");
      router.refresh();
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : "Erreur creation contrat");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <form className="form" onSubmit={onSubmit}>
      <div className="form-grid">
        <label className="field full">
        <span>Numero de contrat</span>
        <input name="contractNumber" placeholder="Ex: CTR-ALPHA-2026-BIS" required />
      </label>

        <label className="field full">
        <span>Client</span>
        <select
          name="clientId"
          value={selectedClientId}
          onChange={(event) => setSelectedClientId(event.target.value)}
          required
        >
          {clients.length === 0 ? <option value="">Aucun client</option> : null}
          {clients.map((client) => (
            <option key={client.id} value={client.id}>
              {client.name}
            </option>
          ))}
        </select>
      </label>

        <label className="field">
        <span>Date de debut</span>
        <input name="validFrom" type="date" required />
      </label>

        <label className="field">
        <span>Date de fin</span>
        <input name="validTo" type="date" required />
      </label>
      </div>

      {error ? <p className="error">{error}</p> : null}
      <button className="button" type="submit" disabled={isSubmitting}>
        {isSubmitting ? "Creation..." : "Creer le contrat"}
      </button>
    </form>
  );
}
