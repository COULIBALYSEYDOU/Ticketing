import { LoginForm } from "../../components/login-form";

export default function LoginPage() {
  return (
    <main className="container">
      <div className="page-header">
        <div>
          <h1>Connexion</h1>
          <p>Acces a la plateforme Upsilon Business Solutions selon le role du compte.</p>
        </div>
      </div>

      <section className="card">
        <LoginForm />
      </section>

      <section className="card" style={{ marginTop: 14 }}>
        <h3>Comptes de demonstration</h3>
        <p className="meta-item">admin@ticketflow.local / Passer123!</p>
        <p className="meta-item">engineer@ticketflow.local / Passer123!</p>
        <p className="meta-item">commercial@ticketflow.local / Passer123!</p>
        <p className="meta-item">client@ticketflow.local / Passer123!</p>
      </section>
    </main>
  );
}
