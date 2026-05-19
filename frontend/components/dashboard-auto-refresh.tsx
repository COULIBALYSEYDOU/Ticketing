"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useState } from "react";

type DashboardAutoRefreshProps = {
  intervalMs?: number;
  enabled?: boolean;
};

export function DashboardAutoRefresh({ intervalMs = 60000, enabled = true }: DashboardAutoRefreshProps) {
  const router = useRouter();
  const [lastRefreshAt, setLastRefreshAt] = useState<Date>(new Date());
  const [remainingSec, setRemainingSec] = useState(Math.floor(intervalMs / 1000));
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
    setLastRefreshAt(new Date());
  }, []);

  useEffect(() => {
    if (!enabled || intervalMs <= 0) {
      return;
    }
    const timer = setInterval(() => {
      router.refresh();
    }, intervalMs);
    return () => clearInterval(timer);
  }, [enabled, intervalMs, router]);

  useEffect(() => {
    if (!enabled || intervalMs <= 0) {
      return;
    }
    const secondTimer = setInterval(() => {
      setRemainingSec((prev) => {
        if (prev <= 1) {
          setLastRefreshAt(new Date());
          return Math.floor(intervalMs / 1000);
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(secondTimer);
  }, [enabled, intervalMs]);

  if (!enabled) {
    return null;
  }

  return (
    <p className="ticket-dashboard-hint" style={{ marginBottom: 10 }}>
      Derniere mise a jour: {mounted ? lastRefreshAt.toLocaleTimeString("fr-FR") : "--:--:--"} - prochain refresh dans{" "}
      {remainingSec}s.
    </p>
  );
}
