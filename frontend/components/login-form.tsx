"use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import { login } from "../lib/api";

export function LoginForm() {
  const router = useRouter();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    const email = String(formData.get("email") ?? "").trim();
    const password = String(formData.get("password") ?? "");

    if (!email || !password) {
      setError("Email et mot de passe sont obligatoires.");
      return;
    }

    setIsSubmitting(true);
    setError(null);
    try {
      const response = await login(email, password);
      const sessionResponse = await fetch("/api/auth/session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          accessToken: response.accessToken,
          refreshToken: response.refreshToken
        })
      });
      if (!sessionResponse.ok) {
        throw new Error("Echec creation session");
      }
      router.push("/dashboard");
      router.refresh();
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : "Echec de connexion");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <form className="form" onSubmit={onSubmit}>
      <div className="form-grid">
        <label className="field full">
          <span>Email</span>
          <input name="email" type="email" placeholder="admin@ticketflow.local" required />
        </label>
        <label className="field full">
          <span>Mot de passe</span>
          <input name="password" type="password" placeholder="Passer123!" required />
        </label>
      </div>
      {error ? <p className="error">{error}</p> : null}
      <button className="button" type="submit" disabled={isSubmitting}>
        {isSubmitting ? "Connexion..." : "Se connecter"}
      </button>
    </form>
  );
}
