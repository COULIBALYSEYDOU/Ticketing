import {
  MaintenanceStatus,
  MaintenanceType,
  PrismaClient,
  UserRole,
  TicketPriority,
  TicketStatus
} from "@prisma/client";
import { hash } from "bcryptjs";

const prisma = new PrismaClient();

async function main() {
  const defaultPasswordHash = await hash("Passer123!", 10);

  await prisma.user.upsert({
    where: { email: "admin@ticketflow.local" },
    update: {
      fullName: "Super Admin",
      role: UserRole.SUPER_ADMIN,
      isActive: true,
      password: defaultPasswordHash
    },
    create: {
      fullName: "Super Admin",
      email: "admin@ticketflow.local",
      password: defaultPasswordHash,
      role: UserRole.SUPER_ADMIN
    }
  });

  await prisma.user.upsert({
    where: { email: "engineer@ticketflow.local" },
    update: {
      fullName: "Ingenieur Support",
      role: UserRole.ENGINEER,
      isActive: true,
      password: defaultPasswordHash
    },
    create: {
      fullName: "Ingenieur Support",
      email: "engineer@ticketflow.local",
      password: defaultPasswordHash,
      role: UserRole.ENGINEER
    }
  });

  await prisma.user.upsert({
    where: { email: "commercial@ticketflow.local" },
    update: {
      fullName: "Commercial Principal",
      role: UserRole.COMMERCIAL,
      isActive: true,
      password: defaultPasswordHash
    },
    create: {
      fullName: "Commercial Principal",
      email: "commercial@ticketflow.local",
      password: defaultPasswordHash,
      role: UserRole.COMMERCIAL
    }
  });

  const clientA = await prisma.client.upsert({
    where: { id: "11111111-1111-1111-1111-111111111111" },
    update: { name: "Alpha Industrie", email: "contact@alpha.test" },
    create: {
      id: "11111111-1111-1111-1111-111111111111",
      name: "Alpha Industrie",
      email: "contact@alpha.test",
      phone: "+33 1 11 11 11 11"
    }
  });

  await prisma.user.upsert({
    where: { email: "client@ticketflow.local" },
    update: {
      fullName: "Client Demo",
      role: UserRole.CLIENT,
      isActive: true,
      password: defaultPasswordHash,
      clientId: clientA.id
    },
    create: {
      fullName: "Client Demo",
      email: "client@ticketflow.local",
      password: defaultPasswordHash,
      role: UserRole.CLIENT,
      clientId: clientA.id
    }
  });

  const clientB = await prisma.client.upsert({
    where: { id: "22222222-2222-2222-2222-222222222222" },
    update: { name: "Beta Services", email: "it@beta.test" },
    create: {
      id: "22222222-2222-2222-2222-222222222222",
      name: "Beta Services",
      email: "it@beta.test",
      phone: "+33 1 22 22 22 22"
    }
  });

  const equipmentA1 = await prisma.equipment.upsert({
    where: { serialNumber: "SN-ALPHA-001" },
    update: { label: "Serveur supervision" },
    create: {
      serialNumber: "SN-ALPHA-001",
      label: "Serveur supervision",
      clientId: clientA.id
    }
  });

  await prisma.equipment.upsert({
    where: { serialNumber: "SN-ALPHA-002" },
    update: { label: "Switch coeur reseau" },
    create: {
      serialNumber: "SN-ALPHA-002",
      label: "Switch coeur reseau",
      clientId: clientA.id
    }
  });

  const equipmentB1 = await prisma.equipment.upsert({
    where: { serialNumber: "SN-BETA-001" },
    update: { label: "Firewall principal" },
    create: {
      serialNumber: "SN-BETA-001",
      label: "Firewall principal",
      clientId: clientB.id
    }
  });

  const now = new Date();
  const oneYearLater = new Date(now);
  oneYearLater.setFullYear(now.getFullYear() + 1);
  const lastYear = new Date(now);
  lastYear.setFullYear(now.getFullYear() - 1);

  const existingTickets = await prisma.ticket.count();
  if (existingTickets === 0) {
    await prisma.ticket.createMany({
      data: [
        {
          title: "Incident supervision",
          description: "Le tableau de supervision ne remonte plus les alertes.",
          priority: TicketPriority.HIGH,
          status: TicketStatus.OPEN,
          clientId: clientA.id,
          equipmentId: equipmentA1.id
        },
        {
          title: "Latence reseau",
          description: "Ralentissements importants observes depuis ce matin.",
          priority: TicketPriority.MEDIUM,
          status: TicketStatus.IN_PROGRESS,
          clientId: clientB.id,
          equipmentId: equipmentB1.id
        }
      ]
    });
  }

  await prisma.contract.upsert({
    where: { contractNumber: "CTR-ALPHA-2026" },
    update: {
      validFrom: now,
      validTo: oneYearLater
    },
    create: {
      contractNumber: "CTR-ALPHA-2026",
      clientId: clientA.id,
      validFrom: now,
      validTo: oneYearLater
    }
  });

  await prisma.contract.upsert({
    where: { contractNumber: "CTR-BETA-2025" },
    update: {
      validFrom: lastYear,
      validTo: now
    },
    create: {
      contractNumber: "CTR-BETA-2025",
      clientId: clientB.id,
      validFrom: lastYear,
      validTo: now
    }
  });

  const existingMaintenance = await prisma.maintenance.count();
  if (existingMaintenance === 0) {
    const tomorrow = new Date(now);
    tomorrow.setDate(now.getDate() + 1);

    await prisma.maintenance.createMany({
      data: [
        {
          type: MaintenanceType.PREVENTIVE,
          status: MaintenanceStatus.PLANNED,
          scheduledAt: tomorrow,
          clientId: clientA.id,
          equipmentId: equipmentA1.id
        },
        {
          type: MaintenanceType.CURATIVE,
          status: MaintenanceStatus.IN_PROGRESS,
          scheduledAt: now,
          clientId: clientB.id,
          equipmentId: equipmentB1.id
        }
      ]
    });
  }
}

main()
  .then(async () => {
    await prisma.$disconnect();
  })
  .catch(async (error) => {
    console.error(error);
    await prisma.$disconnect();
    process.exit(1);
  });
