#!/usr/bin/env node

const API_BASE_URL = process.env.API_BASE_URL ?? "http://localhost:3001/api";

function logStep(message) {
  console.log(`\n[STEP] ${message}`);
}

function assertCondition(condition, message) {
  if (!condition) {
    throw new Error(message);
  }
}

async function request(path, options = {}) {
  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...(options.headers ?? {})
    }
  });
  const text = await response.text();
  let body = null;
  try {
    body = text ? JSON.parse(text) : null;
  } catch {
    body = text;
  }
  return { status: response.status, body };
}

async function login(email, password) {
  const { status, body } = await request("/auth/login", {
    method: "POST",
    body: JSON.stringify({ email, password })
  });
  assertCondition(status === 201 || status === 200, `Login failed for ${email}`);
  assertCondition(body?.accessToken, `No accessToken for ${email}`);
  assertCondition(
    typeof body?.refreshToken === "string" && body.refreshToken.length >= 32,
    `No refreshToken for ${email}`
  );
  return { accessToken: body.accessToken, refreshToken: body.refreshToken };
}

async function run() {
  console.log(`API Base URL: ${API_BASE_URL}`);

  logStep("Login comptes demo");
  const adminSession = await login("admin@ticketflow.local", "Passer123!");
  const engineerSession = await login("engineer@ticketflow.local", "Passer123!");
  const clientSession = await login("client@ticketflow.local", "Passer123!");
  const adminToken = adminSession.accessToken;
  const engineerToken = engineerSession.accessToken;
  const clientToken = clientSession.accessToken;

  logStep("Verifier /auth/refresh (rotation)");
  const refreshBad = await request("/auth/refresh", {
    method: "POST",
    body: JSON.stringify({ refreshToken: "deadbeefdeadbeefdeadbeefdeadbeefdeadbeefdeadbeefdeadbeefdeadbeef" })
  });
  assertCondition(refreshBad.status === 401, "POST /auth/refresh doit echouer avec un jeton inconnu");

  const refreshOk = await request("/auth/refresh", {
    method: "POST",
    body: JSON.stringify({ refreshToken: adminSession.refreshToken })
  });
  assertCondition(refreshOk.status === 200 || refreshOk.status === 201, "POST /auth/refresh admin a echoue");
  assertCondition(refreshOk.body?.accessToken, "refresh sans nouvel accessToken");
  assertCondition(
    typeof refreshOk.body?.refreshToken === "string" && refreshOk.body.refreshToken !== adminSession.refreshToken,
    "refresh doit retourner un nouveau refresh (rotation)"
  );
  const adminTokenAfterRefresh = refreshOk.body.accessToken;
  const meAfterRefresh = await request("/auth/me", {
    headers: { Authorization: `Bearer ${adminTokenAfterRefresh}` }
  });
  assertCondition(meAfterRefresh.status === 200, "GET /auth/me doit marcher avec le jeton issu du refresh");

  const refreshReplay = await request("/auth/refresh", {
    method: "POST",
    body: JSON.stringify({ refreshToken: adminSession.refreshToken })
  });
  assertCondition(refreshReplay.status === 401, "Reutiliser l'ancien refresh apres rotation doit echouer");

  logStep("Verifier /auth/logout (revoque les refresh en base)");
  const logoutAdmin = await request("/auth/logout", {
    method: "POST",
    headers: { Authorization: `Bearer ${adminTokenAfterRefresh}` }
  });
  assertCondition(
    logoutAdmin.status === 200 || logoutAdmin.status === 201,
    "POST /auth/logout admin a echoue"
  );
  const refreshAfterLogout = await request("/auth/refresh", {
    method: "POST",
    body: JSON.stringify({ refreshToken: refreshOk.body.refreshToken })
  });
  assertCondition(refreshAfterLogout.status === 401, "Refresh doit echouer apres logout");

  logStep("Verifier endpoint /auth/me");
  const meAdmin = await request("/auth/me", { headers: { Authorization: `Bearer ${adminToken}` } });
  assertCondition(meAdmin.status === 200, "GET /auth/me failed for admin");
  assertCondition(meAdmin.body?.role === "SUPER_ADMIN", "Admin role mismatch");

  logStep("Verifier dashboards et reports");
  const roleDashboards = await request("/reports/roles", {
    headers: { Authorization: `Bearer ${adminToken}` }
  });
  assertCondition(roleDashboards.status === 200, "GET /reports/roles failed");

  const ticketReportNoAuth = await request("/reports/tickets");
  assertCondition(ticketReportNoAuth.status === 401, "GET /reports/tickets must require authentication");

  const ticketReportAdmin = await request("/reports/tickets", {
    headers: { Authorization: `Bearer ${adminToken}` }
  });
  assertCondition(ticketReportAdmin.status === 200, "GET /reports/tickets failed for admin");
  assertCondition(typeof ticketReportAdmin.body?.total === "number", "Tickets report payload invalid");

  const ticketReportClient = await request("/reports/tickets", {
    headers: { Authorization: `Bearer ${clientToken}` }
  });
  assertCondition(ticketReportClient.status === 200, "GET /reports/tickets failed for client");
  assertCondition(
    ticketReportClient.body?.total <= ticketReportAdmin.body?.total,
    "Client tickets report should be scoped (<= global total)"
  );

  const contractsReport = await request("/reports/contracts", {
    headers: { Authorization: `Bearer ${engineerToken}` }
  });
  assertCondition(contractsReport.status === 200, "GET /reports/contracts failed");

  const maintenanceReport = await request("/reports/maintenance", {
    headers: { Authorization: `Bearer ${adminToken}` }
  });
  assertCondition(maintenanceReport.status === 200, "GET /reports/maintenance failed");

  const ticketsListNoAuth = await request("/tickets");
  assertCondition(ticketsListNoAuth.status === 401, "GET /tickets must require authentication");

  const ticketsCreateNoAuth = await request("/tickets", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      title: "x",
      description: "y",
      priority: "MEDIUM",
      clientId: "00000000-0000-4000-8000-000000000001"
    })
  });
  assertCondition(ticketsCreateNoAuth.status === 401, "POST /tickets must require authentication");

  const ticketsListEngineer = await request("/tickets", {
    headers: { Authorization: `Bearer ${engineerToken}` }
  });
  assertCondition(ticketsListEngineer.status === 200, "GET /tickets failed for engineer");
  assertCondition(Array.isArray(ticketsListEngineer.body), "Tickets list body invalid");

  const contractsListNoAuth = await request("/contracts");
  assertCondition(contractsListNoAuth.status === 401, "GET /contracts must require authentication");

  const contractsCreateNoAuth = await request("/contracts", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      contractNumber: "NO-AUTH-SMOKE",
      clientId: "00000000-0000-4000-8000-000000000001",
      validFrom: "2026-01-01",
      validTo: "2026-12-31"
    })
  });
  assertCondition(contractsCreateNoAuth.status === 401, "POST /contracts must require authentication");

  const maintenanceCreateNoAuth = await request("/maintenance", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      type: "PREVENTIVE",
      scheduledAt: "2026-06-01T10:00:00.000Z",
      clientId: "00000000-0000-4000-8000-000000000001"
    })
  });
  assertCondition(maintenanceCreateNoAuth.status === 401, "POST /maintenance must require authentication");

  const contractsListClient = await request("/contracts", {
    headers: { Authorization: `Bearer ${clientToken}` }
  });
  assertCondition(contractsListClient.status === 200, "GET /contracts failed for client");

  const maintenanceListNoAuth = await request("/maintenance");
  assertCondition(maintenanceListNoAuth.status === 401, "GET /maintenance must require authentication");

  const ticketsAtRiskNoAuth = await request("/reports/tickets-at-risk");
  assertCondition(ticketsAtRiskNoAuth.status === 401, "GET /reports/tickets-at-risk must require authentication");

  const ticketsAtRiskClient = await request("/reports/tickets-at-risk", {
    headers: { Authorization: `Bearer ${clientToken}` }
  });
  assertCondition(ticketsAtRiskClient.status === 200, "GET /reports/tickets-at-risk failed for client");

  const slaQueueAdmin = await request("/reports/sla-action-queue?limit=3", {
    headers: { Authorization: `Bearer ${adminToken}` }
  });
  assertCondition(slaQueueAdmin.status === 200, "GET /reports/sla-action-queue failed for admin");

  logStep("Exports pilotage et SLA par client (JWT + roles)");
  const kpiCsvNoAuth = await request("/reports/export/kpi.csv");
  assertCondition(kpiCsvNoAuth.status === 401, "KPI CSV export must require authentication");

  const kpiCsvClient = await request("/reports/export/kpi.csv?days=7", {
    headers: { Authorization: `Bearer ${clientToken}` }
  });
  assertCondition(kpiCsvClient.status === 403, "CLIENT must not access KPI CSV export");

  const kpiCsvAdmin = await request("/reports/export/kpi.csv?days=7", {
    headers: { Authorization: `Bearer ${adminToken}` }
  });
  assertCondition(kpiCsvAdmin.status === 200, "Admin KPI CSV export failed");
  assertCondition(typeof kpiCsvAdmin.body === "string", "KPI CSV body must be textual");

  const managementCsvEngineer = await request("/reports/export/management.csv?days=30", {
    headers: { Authorization: `Bearer ${engineerToken}` }
  });
  assertCondition(managementCsvEngineer.status === 200, "Engineer management CSV export failed");

  const slaByClientNoAuth = await request("/reports/sla-by-client?days=30");
  assertCondition(slaByClientNoAuth.status === 401, "SLA by client must require authentication");

  const slaByClientClient = await request("/reports/sla-by-client?days=30", {
    headers: { Authorization: `Bearer ${clientToken}` }
  });
  assertCondition(slaByClientClient.status === 200, "GET /reports/sla-by-client failed for client");

  const slaByClientAdmin = await request("/reports/sla-by-client?days=30", {
    headers: { Authorization: `Bearer ${adminToken}` }
  });
  assertCondition(slaByClientAdmin.status === 200, "Admin SLA by client report failed");
  assertCondition(
    typeof slaByClientAdmin.body?.totalTickets === "number",
    "SLA by client payload invalid"
  );

  const ticketsCsvNoAuth = await request("/reports/export/tickets.csv");
  assertCondition(ticketsCsvNoAuth.status === 401, "Tickets CSV export must require authentication");

  const ticketsCsvClient = await request("/reports/export/tickets.csv", {
    headers: { Authorization: `Bearer ${clientToken}` }
  });
  assertCondition(ticketsCsvClient.status === 403, "CLIENT must not access tickets CSV export");

  const ticketsCsvAdmin = await request("/reports/export/tickets.csv", {
    headers: { Authorization: `Bearer ${adminToken}` }
  });
  assertCondition(ticketsCsvAdmin.status === 200, "Admin tickets CSV export failed");

  const kpiJsonNoAuth = await request("/reports/kpi?days=30");
  assertCondition(kpiJsonNoAuth.status === 401, "KPI JSON report must require authentication");

  const kpiJsonEngineer = await request("/reports/kpi?days=30", {
    headers: { Authorization: `Bearer ${engineerToken}` }
  });
  assertCondition(kpiJsonEngineer.status === 200, "Engineer KPI JSON report failed");
  assertCondition(typeof kpiJsonEngineer.body?.periodDays === "number", "KPI JSON payload invalid");

  const kpiJsonClient = await request("/reports/kpi?days=30", {
    headers: { Authorization: `Bearer ${clientToken}` }
  });
  assertCondition(kpiJsonClient.status === 200, "CLIENT KPI JSON report failed");
  assertCondition(typeof kpiJsonClient.body?.periodDays === "number", "CLIENT KPI JSON payload invalid");

  logStep("Verifier controle d acces users");
  const usersAdmin = await request("/users", { headers: { Authorization: `Bearer ${adminToken}` } });
  assertCondition(usersAdmin.status === 200, "Admin cannot list users");

  const usersClient = await request("/users", { headers: { Authorization: `Bearer ${clientToken}` } });
  assertCondition(usersClient.status === 403, "Client should not access /users");

  logStep("Notifications et renouvellement contrat (JWT)");
  const notificationsNoAuth = await request("/notifications");
  assertCondition(notificationsNoAuth.status === 401, "GET /notifications must require authentication");

  const notificationsReadNoAuth = await request("/notifications/read", {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ id: "00000000-0000-4000-8000-000000000099" })
  });
  assertCondition(notificationsReadNoAuth.status === 401, "PATCH /notifications/read must require authentication");

  const catalogPostClientForbidden = await request("/catalog/clients", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${clientToken}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({ name: "Smoke Client Interdit", email: "smoke-forbidden@example.local" })
  });
  assertCondition(catalogPostClientForbidden.status === 403, "CLIENT must not POST /catalog/clients");

  const contractRenewNoAuth = await request("/contracts/00000000-0000-4000-8000-000000000099/renew", {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ validFrom: "2026-01-01", validTo: "2026-12-31" })
  });
  assertCondition(contractRenewNoAuth.status === 401, "PATCH /contracts/:id/renew must require authentication");

  logStep("Catalogue et creation (JWT)");
  const catalogNoAuth = await request("/catalog/clients");
  assertCondition(catalogNoAuth.status === 401, "GET /catalog/clients must require authentication");

  const catalogEngineersClient = await request("/catalog/engineers", {
    headers: { Authorization: `Bearer ${clientToken}` }
  });
  assertCondition(catalogEngineersClient.status === 403, "CLIENT must not list catalog engineers");

  logStep("Workflow ticket creation -> assignation -> escalation");
  const clients = await request("/catalog/clients", {
    headers: { Authorization: `Bearer ${adminToken}` }
  });
  assertCondition(clients.status === 200 && Array.isArray(clients.body) && clients.body.length > 0, "No clients found");
  const clientId = clients.body[0].id;

  const equipments = await request(`/catalog/equipments?clientId=${clientId}`, {
    headers: { Authorization: `Bearer ${adminToken}` }
  });
  assertCondition(equipments.status === 200 && Array.isArray(equipments.body), "Catalog equipments failed");
  const equipmentId = equipments.body[0]?.id;

  const createdTicket = await request("/tickets", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${adminToken}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      title: `Smoke test ticket ${Date.now()}`,
      description: "Validation recette V1",
      priority: "MEDIUM",
      clientId,
      equipmentId
    })
  });
  assertCondition(createdTicket.status === 201 || createdTicket.status === 200, "Ticket creation failed");
  const ticketId = createdTicket.body.id;

  const engineers = await request("/users/engineers", {
    headers: { Authorization: `Bearer ${adminToken}` }
  });
  assertCondition(engineers.status === 200 && engineers.body.length > 0, "No engineers available");
  const engineerId = engineers.body[0].id;

  const assignedTicket = await request(`/tickets/${ticketId}/assign`, {
    method: "PATCH",
    headers: { Authorization: `Bearer ${adminToken}` },
    body: JSON.stringify({ assignedEngineerId: engineerId })
  });
  assertCondition(assignedTicket.status === 200, "Ticket assignation failed");

  const escalatedTicket = await request(`/tickets/${ticketId}/escalate`, {
    method: "PATCH",
    headers: { Authorization: `Bearer ${engineerToken}` },
    body: JSON.stringify({ reason: "Smoke test escalation" })
  });
  assertCondition(escalatedTicket.status === 200, "Ticket escalation failed");

  logStep("Verifier audit et notifications");
  const auditNoAuth = await request(`/audit/Ticket/${ticketId}`);
  assertCondition(auditNoAuth.status === 401, "GET /audit must require authentication");

  const auditClientUnknown = await request("/audit/Ticket/00000000-0000-4000-8000-000000000099", {
    headers: { Authorization: `Bearer ${clientToken}` }
  });
  assertCondition(auditClientUnknown.status === 404, "CLIENT audit for unknown ticket must be 404");

  const auditEvents = await request(`/audit/Ticket/${ticketId}`, {
    headers: { Authorization: `Bearer ${adminToken}` }
  });
  assertCondition(auditEvents.status === 200, "Audit endpoint failed");
  assertCondition(Array.isArray(auditEvents.body), "Audit payload invalid");

  const notifications = await request("/notifications", {
    headers: { Authorization: `Bearer ${adminToken}` }
  });
  assertCondition(notifications.status === 200, "Notifications endpoint failed");
  assertCondition(Array.isArray(notifications.body), "Notifications payload invalid");

  console.log("\n✅ Smoke test V1 terminé avec succès.");
}

run().catch((error) => {
  console.error("\n❌ Smoke test V1 échoué:", error.message);
  process.exit(1);
});
