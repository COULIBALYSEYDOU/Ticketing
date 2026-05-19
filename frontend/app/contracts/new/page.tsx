import Link from "next/link";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getMe } from "../../../lib/api";
import { ContractCreateForm } from "../../../components/contract-create-form";

export default async function NewContractPage() {
  const accessToken = (await cookies()).get("tf_access_token")?.value;
  if (!accessToken) {
    redirect("/login");
  }
  const me = await getMe(accessToken);
  if (me.role === "CLIENT") {
    redirect("/contracts");
  }

  return (
    <main className="container">
      <div className="page-header">
        <div>
          <h1>Creer un contrat</h1>
          <p>Ajout d'un nouveau contrat et periode de validite.</p>
        </div>
        <Link className="button ghost" href="/contracts">
          Retour contrats
        </Link>
      </div>
      <section className="card">
        <ContractCreateForm />
      </section>
    </main>
  );
}
