import "./globals.css";
import type { Metadata } from "next";
import { cookies } from "next/headers";
import type { ReactNode } from "react";
import Link from "next/link";
import { LogoutButton } from "../components/logout-button";
import { RouteThemeSync } from "../components/route-theme-sync";
import { DevUpsilonCorner } from "../components/dev-upsilon-corner";
import { SupportChatbotRoot } from "../components/support-chatbot-root";
import { ThemeToggle } from "../components/theme-toggle";
import { UPSILON_SITE_URL } from "../lib/upsilon-site";

export const metadata: Metadata = {
  title: "Plateforme Ticket",
  description: "Gestion des tickets, contrats et maintenances"
};

type RootLayoutProps = {
  children: ReactNode;
};

export default async function RootLayout({ children }: RootLayoutProps) {
  const hasSession = Boolean((await cookies()).get("tf_access_token")?.value);

  return (
    <html lang="fr" data-ui="v2-warm">
      <body>
        <RouteThemeSync />
        <div className="app-shell">
          <header className="topbar">
            <div className="topbar-inner">
              <Link
                href={UPSILON_SITE_URL}
                target="_blank"
                rel="noopener noreferrer"
                prefetch={false}
                className="brand"
              >
                <img src="/upsilon-logo.png" alt="Upsilon Business Solutions" className="brand-logo" />
              </Link>
              <nav className="topnav">
                <Link href="/">Accueil</Link>
                <Link href="/tickets">Tickets</Link>
                <Link href="/contracts">Contrats</Link>
                <Link href="/maintenance">Maintenance</Link>
                <Link href="/reports">Rapports</Link>
                <ThemeToggle />
                {hasSession ? (
                  <>
                    <Link href="/dashboard">Dashboard</Link>
                    <Link href="/notifications">Notifications</Link>
                    <Link href="/admin/users">Admin</Link>
                    <LogoutButton />
                  </>
                ) : (
                  <Link href="/login" className="topnav-login">
                    Connexion
                  </Link>
                )}
              </nav>
            </div>
          </header>
          <div className="page-content">{children}</div>
        </div>
        <DevUpsilonCorner />
        <SupportChatbotRoot />
      </body>
    </html>
  );
}
