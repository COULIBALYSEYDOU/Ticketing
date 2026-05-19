import Link from "next/link";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getContractsWithToken } from "../../lib/api";
import { loadContractsReportForSession } from "../../lib/reports-with-session";
import { ContractRenewForm } from "../../components/contract-renew-form";

export const dynamic = "force-dynamic";

function getContractState(validTo: string) {
  return new Date(validTo) >= new Date() ? "ACTIF" : "EXPIRE";
}

type ContractsPageProps = {
  searchParams?: { state?: string; search?: string } | Promise<{ state?: string; search?: string }>;
};

export default async function ContractsPage({ searchParams }: ContractsPageProps) {
  const accessToken = (await cookies()).get("tf_access_token")?.value;
  if (!accessToken) {
    redirect("/login");
  }
  const [contracts, report] = await Promise.all([
    getContractsWithToken(accessToken),
    loadContractsReportForSession(accessToken)
  ]);
  const params =
    searchParams &&
    typeof (searchParams as Promise<{ state?: string; search?: string }>).then === "function"
      ? await (searchParams as Promise<{ state?: string; search?: string }>)
      : (searchParams as { state?: string; search?: string } | undefined);

  const filteredContracts = contracts.filter((contract) => {
    const state = getContractState(contract.validTo);
    const matchState = params?.state ? state === params.state : true;
    const search = (params?.search ?? "").trim().toLowerCase();
    const matchSearch = search
      ? contract.contractNumber.toLowerCase().includes(search) ||
        (contract.client?.name ?? "").toLowerCase().includes(search)
      : true;
    return matchState && matchSearch;
  });

  return (
    <main className="container">
      <div className="page-header">
        <div>
          <h1>Contrats</h1>
          <p>Gestion des dates de validite et renouvellements.</p>
        </div>
        <Link className="button" href="/contracts/new">
          Nouveau contrat
        </Link>
      </div>

      <section className="report-grid">
        <article className="card stat-card">
          <p className="label">Total contrats</p>
          <p className="value">{report.total}</p>
        </article>
        <article className="card stat-card">
          <p className="label">Contrats actifs</p>
          <p className="value">{report.active}</p>
        </article>
        <article className="card stat-card">
          <p className="label">Contrats expires</p>
          <p className="value">{report.expired}</p>
        </article>
        <article className="card stat-card">
          <p className="label">Echeance 30 jours</p>
          <p className="value">{report.expiringIn30Days}</p>
        </article>
      </section>

      <section className="card">
        <form className="filter-row" method="GET">
          <label className="field">
            <span>Etat</span>
            <select name="state" defaultValue={params?.state ?? ""}>
              <option value="">Tous</option>
              <option value="ACTIF">ACTIF</option>
              <option value="EXPIRE">EXPIRE</option>
            </select>
          </label>
          <label className="field">
            <span>Recherche</span>
            <input
              name="search"
              defaultValue={params?.search ?? ""}
              placeholder="numero contrat ou client"
            />
          </label>
          <button className="button" type="submit">
            Filtrer
          </button>
        </form>
      </section>

      {filteredContracts.length === 0 ? (
        <p className="card empty-state">Aucun contrat trouve.</p>
      ) : (
        <div className="list">
          {filteredContracts.map((contract) => (
            <article className="card" key={contract.id}>
              <h3>{contract.contractNumber}</h3>
              <div className="meta">
                <span className="meta-item">Client {contract.client?.name ?? contract.clientId}</span>
                <span className="meta-item">
                  Debut {new Date(contract.validFrom).toLocaleDateString("fr-FR")}
                </span>
                <span className="meta-item">
                  Fin {new Date(contract.validTo).toLocaleDateString("fr-FR")}
                </span>
                <span className={`badge badge-status-${getContractState(contract.validTo)}`}>
                  {getContractState(contract.validTo)}
                </span>
              </div>
              <ContractRenewForm contractId={contract.id} />
            </article>
          ))}
        </div>
      )}
    </main>
  );
}
