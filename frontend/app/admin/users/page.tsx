import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import Link from "next/link";
import { getEngineers, getMaintenanceWithToken, getMe, getTicketsWithToken, getUsers } from "../../../lib/api";
import { AdminUsersPanel } from "../../../components/admin-users-panel";

export const dynamic = "force-dynamic";

export default async function AdminUsersPage() {
  const accessToken = (await cookies()).get("tf_access_token")?.value;
  if (!accessToken) {
    redirect("/login");
  }

  let me;
  try {
    me = await getMe(accessToken);
  } catch {
    redirect("/login");
  }

  if (me.role !== "SUPER_ADMIN") {
    redirect("/dashboard");
  }

  const [users, engineers, tickets, maintenance] = await Promise.all([
    getUsers(accessToken),
    getEngineers(accessToken),
    getTicketsWithToken(accessToken),
    getMaintenanceWithToken(accessToken)
  ]);

  return (
    <main className="container">
      <div className="page-header">
        <div>
          <h1>Administration</h1>
          <p>Utilisateurs, assignations tickets et maintenances (Super Admin).</p>
        </div>
        <Link className="button ghost" href="/dashboard">
          Retour dashboard
        </Link>
      </div>
      <AdminUsersPanel users={users} engineers={engineers} tickets={tickets} maintenance={maintenance} />
    </main>
  );
}
