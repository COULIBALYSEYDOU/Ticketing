import Link from "next/link";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getMe } from "../../../lib/api";
import { ClientCreateForm } from "../../../components/client-create-form";

export default async function NewClientPage() {
  const accessToken = (await cookies()).get("tf_access_token")?.value;
  if (!accessToken) {
    redirect("/login");
  }
  const me = await getMe(accessToken);
  if (me.role === "CLIENT") {
    redirect("/");
  }

  return (
    <main className="container">
      <div className="page-header">
        <div>
          <h1>Nouveau client</h1>
          <p>Enregistrez un client pour pouvoir lui rattacher tickets, contrats et maintenance.</p>
        </div>
        <Link className="button ghost" href="/tickets/new">
          Retour creation ticket
        </Link>
      </div>
      <section className="card">
        <ClientCreateForm />
      </section>
    </main>
  );
}
