import Link from "next/link";
import { UPSILON_SITE_URL } from "../lib/upsilon-site";

/** Remplace visuellement l’indicateur Next.js (N) en dev : le framework ne permet pas d’y mettre un logo custom. */
export function DevUpsilonCorner() {
  if (process.env.NODE_ENV === "production") {
    return null;
  }
  return (
    <Link
      href={UPSILON_SITE_URL}
      target="_blank"
      rel="noopener noreferrer"
      prefetch={false}
      className="dev-upsilon-corner"
      aria-label="Upsilon Business Solutions — ouvrir le site web (nouvel onglet)"
      title="Site Upsilon Business Solutions"
    >
      <img src="/upsilon-logo.png" alt="" className="dev-upsilon-corner-img" />
    </Link>
  );
}
