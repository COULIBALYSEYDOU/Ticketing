"use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import { patchContractRenewBrowser } from "../lib/api";
import { revalidateAppCache } from "../lib/revalidate-app";

type ContractRenewFormProps = {
  contractId: string;
};

export function ContractRenewForm({ contractId }: ContractRenewFormProps) {
  const router = useRouter();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    const validFrom = String(formData.get("validFrom") ?? "").trim();
    const validTo = String(formData.get("validTo") ?? "").trim();

    if (!validFrom || !validTo) {
      setError("Dates de renouvellement obligatoires.");
      return;
    }

    setIsSubmitting(true);
    setError(null);
    try {
      await patchContractRenewBrowser(contractId, { validFrom, validTo });
      await revalidateAppCache("/contracts");
      router.refresh();
      (event.currentTarget as HTMLFormElement).reset();
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : "Erreur renouvellement");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <form className="inline-form" onSubmit={onSubmit}>
      <label className="field">
        <span>Nouveau debut de validite</span>
        <input name="validFrom" type="date" required />
      </label>
      <label className="field">
        <span>Nouvelle fin de validite</span>
        <input name="validTo" type="date" required />
      </label>
      {error ? <p className="error">{error}</p> : null}
      <button className="button" type="submit" disabled={isSubmitting}>
        {isSubmitting ? "Renouvellement..." : "Renouveler"}
      </button>
    </form>
  );
}
