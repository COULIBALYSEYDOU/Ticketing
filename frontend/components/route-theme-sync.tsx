"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";

const darkPrefixes = [
  "/dashboard",
  "/tickets",
  "/contracts",
  "/maintenance",
  "/notifications",
  "/admin",
  "/reports"
];

export function RouteThemeSync() {
  const pathname = usePathname();

  useEffect(() => {
    const html = document.documentElement;
    const isDark =
      pathname === "/" || darkPrefixes.some((prefix) => pathname.startsWith(prefix));
    const routeTheme = isDark ? "dark" : "light";
    const stored = window.localStorage.getItem("theme-preference");
    const appliedTheme = stored === "dark" || stored === "light" ? stored : routeTheme;

    html.setAttribute("data-route-theme", routeTheme);
    html.setAttribute("data-theme", appliedTheme);
    html.removeAttribute("data-route-home");
  }, [pathname]);

  return null;
}
