"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import {
  adminAssignMaintenanceAction,
  adminAssignTicketAction,
  adminCreateUserAction,
  adminDeleteUserAction,
  adminSetUserActiveAction
} from "../app/admin/users/actions";
import type { AdminUser, Maintenance, Ticket, UserRole } from "../lib/ticket-types";

const roles: UserRole[] = ["CLIENT", "COMMERCIAL", "ENGINEER", "SUPER_ADMIN"];

type AdminUsersPanelProps = {
  users: AdminUser[];
  engineers: Pick<AdminUser, "id" | "fullName" | "email" | "role">[];
  tickets: Ticket[];
  maintenance: Maintenance[];
};

export function AdminUsersPanel({ users, engineers, tickets, maintenance }: AdminUsersPanelProps) {
  const router = useRouter();
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  return (
    <div className="list">
      {error ? (
        <p className="card error" style={{ margin: 0 }}>
          {error}
        </p>
      ) : null}
      {message ? (
        <p className="card" style={{ margin: 0 }}>
          {message}
        </p>
      ) : null}

      <section className="card">
        <h2>Creer un utilisateur</h2>
        <form
          action={async (formData) => {
            setError(null);
            setMessage(null);
            try {
              await adminCreateUserAction(formData);
              setMessage("Utilisateur cree.");
              router.refresh();
            } catch (e) {
              setError(e instanceof Error ? e.message : "Erreur");
            }
          }}
        >
          <div className="form-grid">
            <label className="field">
              <span>Nom complet</span>
              <input name="fullName" required />
            </label>
            <label className="field">
              <span>Email</span>
              <input name="email" type="email" required />
            </label>
            <label className="field">
              <span>Mot de passe</span>
              <input name="password" type="password" minLength={6} required />
            </label>
            <label className="field">
              <span>Role</span>
              <select name="role" defaultValue="CLIENT">
                {roles.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <button className="button" type="submit">
            Creer
          </button>
        </form>
      </section>

      <section className="card">
        <h2>Utilisateurs</h2>
        <div className="list">
          {users.map((u) => (
            <article key={u.id} className="card" style={{ boxShadow: "none" }}>
              <div className="page-header" style={{ marginBottom: 8 }}>
                <div>
                  <h3 style={{ margin: 0 }}>{u.fullName}</h3>
                  <p className="meta-item" style={{ marginTop: 4 }}>
                    {u.email} — {u.role} — {u.isActive ? "actif" : "inactif"}
                  </p>
                </div>
              </div>
              <div className="actions">
                <form
                  action={async (formData) => {
                    setError(null);
                    setMessage(null);
                    try {
                      await adminSetUserActiveAction(formData);
                      setMessage("Statut mis a jour.");
                      router.refresh();
                    } catch (e) {
                      setError(e instanceof Error ? e.message : "Erreur");
                    }
                  }}
                  style={{ display: "inline" }}
                >
                  <input type="hidden" name="userId" value={u.id} />
                  <input type="hidden" name="isActive" value={String(!u.isActive)} />
                  <button className="button secondary" type="submit">
                    {u.isActive ? "Desactiver" : "Activer"}
                  </button>
                </form>
                <button
                  className="button ghost"
                  type="button"
                  onClick={async () => {
                    if (!window.confirm(`Supprimer ${u.email} ?`)) {
                      return;
                    }
                    setError(null);
                    setMessage(null);
                    try {
                      const fd = new FormData();
                      fd.set("userId", u.id);
                      await adminDeleteUserAction(fd);
                      setMessage("Utilisateur supprime.");
                      router.refresh();
                    } catch (e) {
                      setError(e instanceof Error ? e.message : "Erreur");
                    }
                  }}
                >
                  Supprimer
                </button>
              </div>
            </article>
          ))}
        </div>
      </section>

      <section className="card">
        <h2>Assigner un ingenieur a un ticket</h2>
        <form
          className="filter-row"
          action={async (formData) => {
            setError(null);
            setMessage(null);
            try {
              await adminAssignTicketAction(formData);
              setMessage("Ticket assigne.");
              router.refresh();
            } catch (e) {
              setError(e instanceof Error ? e.message : "Erreur");
            }
          }}
        >
          <label className="field">
            <span>Ticket</span>
            <select name="ticketId" required>
              <option value="">Choisir</option>
              {tickets.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.title.length > 48 ? `${t.title.slice(0, 48)}…` : t.title}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            <span>Ingenieur</span>
            <select name="engineerId">
              <option value="">Aucun</option>
              {engineers.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.fullName}
                </option>
              ))}
            </select>
          </label>
          <button className="button" type="submit">
            Assigner
          </button>
        </form>
      </section>

      <section className="card">
        <h2>Assigner un ingenieur a une maintenance</h2>
        <form
          className="filter-row"
          action={async (formData) => {
            setError(null);
            setMessage(null);
            try {
              await adminAssignMaintenanceAction(formData);
              setMessage("Maintenance assignee.");
              router.refresh();
            } catch (e) {
              setError(e instanceof Error ? e.message : "Erreur");
            }
          }}
        >
          <label className="field">
            <span>Maintenance</span>
            <select name="maintenanceId" required>
              <option value="">Choisir</option>
              {maintenance.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.id.slice(0, 8)}… — {m.type} — {m.status}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            <span>Ingenieur</span>
            <select name="assignedUserId">
              <option value="">Aucun</option>
              {engineers.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.fullName}
                </option>
              ))}
            </select>
          </label>
          <button className="button" type="submit">
            Assigner
          </button>
        </form>
      </section>
    </div>
  );
}
