import Link from "next/link";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getMe } from "../../../lib/api";
import { MaintenanceCreateForm } from "../../../components/maintenance-create-form";

export default async function MaintenanceNewPage() {
  const accessToken = (await cookies()).get("tf_access_token")?.value;
  if (!accessToken) {
    redirect("/login");
  }
  const me = await getMe(accessToken);

  return (
    <main className="container">
      <div className="page-header">
        <div>
          <h1>Nouvelle maintenance</h1>
          <p>Planifier une intervention sur un client et un equipement.</p>
        </div>
        <Link className="button ghost" href="/maintenance">
          Retour liste
        </Link>
      </div>
      <section className="card">
        <MaintenanceCreateForm hideStaffFields={me.role === "CLIENT"} />
      </section>
    </main>
  );
}
