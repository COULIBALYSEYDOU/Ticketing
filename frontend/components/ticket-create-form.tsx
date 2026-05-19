"use client";

import { useActionState, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { createTicketAction, type CreateTicketFormState } from "../app/tickets/new/actions";
import {
  ClientOption,
  EngineerOption,
  EquipmentOption,
  incidentImpacts,
  incidentUrgencies,
  ticketPriorities,
  type ContractPriority,
  type IncidentImpact,
  type IncidentUrgency
} from "../lib/ticket-types";

const initialFormState: CreateTicketFormState = { error: null };

type TicketCreateFormProps = {
  clients: ClientOption[];
  equipments: EquipmentOption[];
  engineers: EngineerOption[];
  defaultClientId: string;
  defaultCreatedAtLocal: string;
  /** Si false (compte CLIENT), le champ d'attribution ingénieur est masqué. */
  canAssignEngineer?: boolean;
};

export function TicketCreateForm({
  clients,
  equipments,
  engineers,
  defaultClientId,
  defaultCreatedAtLocal,
  canAssignEngineer = true
}: TicketCreateFormProps) {
  const router = useRouter();
  const [state, formAction, isPending] = useActionState(createTicketAction, initialFormState);
  const [impact, setImpact] = useState<IncidentImpact>("MEDIUM");
  const [urgency, setUrgency] = useState<IncidentUrgency>("MEDIUM");

  const contractPriority = useMemo<ContractPriority>(() => {
    if (impact === "HIGH" && urgency === "URGENT") {
      return "P1";
    }
    if (impact === "MEDIUM" && urgency === "URGENT") {
      return "P1";
    }
    if (impact === "HIGH") {
      return "P2";
    }
    if (impact === "MEDIUM" && urgency === "MEDIUM") {
      return "P2";
    }
    return "P3";
  }, [impact, urgency]);

  return (
    <form className="form" action={formAction}>
      <div className="form-grid">
        <label className="field full">
          <span>Titre</span>
          <input name="title" required placeholder="Ex: Ecran en panne sur site client" />
        </label>

        <label className="field full">
          <span>Description</span>
          <textarea
            name="description"
            required
            rows={5}
            placeholder="Decrivez le probleme et le contexte."
          />
        </label>

        <label className="field">
          <span>Date et heure de creation</span>
          <input
            type="datetime-local"
            name="createdAt"
            defaultValue={defaultCreatedAtLocal}
            aria-describedby="createdAt-hint"
          />
          <span id="createdAt-hint" className="field-hint">
            Modifiable pour une declaration retroactive. Laissez la valeur proposee pour « maintenant ».
          </span>
        </label>

        <label className="field">
          <span>Priorite</span>
          <select name="priority" defaultValue="MEDIUM">
            {ticketPriorities.map((priority) => (
              <option key={priority} value={priority}>
                {priority}
              </option>
            ))}
          </select>
        </label>

        <label className="field">
          <span>Impact</span>
          <select name="impact" value={impact} onChange={(event) => setImpact(event.target.value as IncidentImpact)}>
            {incidentImpacts.map((value) => (
              <option key={value} value={value}>
                {value}
              </option>
            ))}
          </select>
        </label>

        <label className="field">
          <span>Urgence</span>
          <select
            name="urgency"
            value={urgency}
            onChange={(event) => setUrgency(event.target.value as IncidentUrgency)}
          >
            {incidentUrgencies.map((value) => (
              <option key={value} value={value}>
                {value}
              </option>
            ))}
          </select>
        </label>

        <label className="field">
          <span>Priorite contractuelle (auto)</span>
          <input value={contractPriority} readOnly aria-readonly />
          <span className="field-hint">Calculee automatiquement via la matrice impact/urgence.</span>
        </label>

        <label className="field">
          <span>Client</span>
          <select
            name="clientId"
            required
            defaultValue={defaultClientId}
            onChange={(event) => {
              const id = event.target.value;
              router.push(id ? `/tickets/new?clientId=${encodeURIComponent(id)}` : "/tickets/new");
            }}
          >
            {clients.length === 0 ? <option value="">Aucun client en base</option> : null}
            {clients.map((client) => (
              <option key={client.id} value={client.id}>
                {client.name}
              </option>
            ))}
          </select>
        </label>

        <label className="field">
          <span>Equipement (optionnel)</span>
          <select name="equipmentId" key={defaultClientId} defaultValue="">
            <option value="">Aucun</option>
            {equipments.map((equipment) => (
              <option key={equipment.id} value={equipment.id}>
                {equipment.serialNumber}
                {equipment.label ? ` — ${equipment.label}` : ""}
              </option>
            ))}
          </select>
        </label>

        {canAssignEngineer ? (
          <label className="field">
            <span>Ingenieur assigne (optionnel)</span>
            <select name="assignedEngineerId" defaultValue="">
              <option value="">Attribuer plus tard</option>
              {engineers.map((engineer) => (
                <option key={engineer.id} value={engineer.id}>
                  {engineer.fullName}
                  {engineer.email ? ` — ${engineer.email}` : ""}
                </option>
              ))}
            </select>
            <span className="field-hint">
              {engineers.length > 0
                ? "Selectionnez un ingenieur par son nom."
                : "Aucun ingenieur actif disponible. Attribution possible ulterieurement."}
            </span>
          </label>
        ) : null}
      </div>

      {state.error ? <p className="error">{state.error}</p> : null}

      <button className="button" type="submit" disabled={isPending || clients.length === 0}>
        {isPending ? "Creation..." : "Creer le ticket"}
      </button>
    </form>
  );
}
