import { BadRequestException, ForbiddenException, Injectable, Logger, NotFoundException } from "@nestjs/common";
import {
  ContractPriority,
  IncidentImpact,
  IncidentUrgency,
  TicketPriority,
  TicketStatus,
  UserRole
} from "@prisma/client";
import type { AccessTokenPayload } from "../auth/auth.service";
import { MailService } from "../mail/mail.service";
import { NotificationService } from "../ops/notification.service";
import { PrismaService } from "../prisma/prisma.service";
import { AssignTicketDto } from "./dto/assign-ticket.dto";
import { CreateTicketDto } from "./dto/create-ticket.dto";
import { UpdateTicketStatusDto } from "./dto/update-ticket-status.dto";

@Injectable()
export class TicketsService {
  private readonly logger = new Logger(TicketsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly mailService: MailService,
    private readonly notificationService: NotificationService
  ) {}

  async create(dto: CreateTicketDto, creator: AccessTokenPayload) {
    let clientId = dto.clientId;
    let assignedEngineerId = dto.assignedEngineerId ?? null;
    if (creator.role === UserRole.CLIENT) {
      if (!creator.clientId) {
        throw new ForbiddenException("Compte client sans rattachement catalogue");
      }
      if (dto.clientId !== creator.clientId) {
        throw new ForbiddenException(
          "Un compte client ne peut creer un ticket que pour l'organisation a laquelle il est rattache."
        );
      }
      clientId = creator.clientId;
      assignedEngineerId = null;
    }

    const client = await this.prisma.client.findUnique({
      where: { id: clientId },
      select: { id: true }
    });

    if (!client) {
      throw new NotFoundException("Client introuvable");
    }

    if (dto.equipmentId) {
      const equipment = await this.prisma.equipment.findFirst({
        where: {
          id: dto.equipmentId,
          clientId
        },
        select: { id: true }
      });

      if (!equipment) {
        throw new BadRequestException("L'equipement ne correspond pas au client");
      }
    }

    const createdAt = dto.createdAt ? new Date(dto.createdAt) : undefined;
    if (dto.createdAt && Number.isNaN(createdAt!.getTime())) {
      throw new BadRequestException("Date de creation invalide");
    }

    const slaAnchor = createdAt ?? new Date();
    const impact = dto.impact ?? IncidentImpact.MEDIUM;
    const urgency = dto.urgency ?? IncidentUrgency.MEDIUM;
    const contractPriority = this.computeContractPriority(impact, urgency);

    const ticket = await this.prisma.ticket.create({
      data: {
        title: dto.title,
        description: dto.description,
        priority: dto.priority,
        impact,
        urgency,
        contractPriority,
        clientId,
        equipmentId: dto.equipmentId ?? null,
        assignedEngineerId,
        gtiDueAt: this.computeGtiDueAt(contractPriority, slaAnchor),
        slaDueAt: this.computeSlaDueAt(contractPriority, slaAnchor),
        ...(createdAt ? { createdAt } : {})
      },
      include: {
        client: {
          select: { id: true, name: true, email: true }
        },
        equipment: {
          select: { id: true, serialNumber: true, label: true }
        }
      }
    });

    void this.mailService
      .sendTicketCreated({
        ticketId: ticket.id,
        title: ticket.title,
        priority: ticket.priority,
        clientName: ticket.client?.name ?? "",
        clientEmail: ticket.client?.email
      })
      .catch((error) => {
        this.logger.warn(`Notification mail non envoyee pour ${ticket.id}: ${(error as Error).message}`);
      });

    return ticket;
  }

  async findAll(status?: TicketStatus, scope?: { clientId: string }) {
    const where = {
      ...(status ? { status } : {}),
      ...(scope?.clientId ? { clientId: scope.clientId } : {})
    };
    return this.prisma.ticket.findMany({
      where: Object.keys(where).length ? where : undefined,
      orderBy: { createdAt: "desc" },
      include: {
        client: { select: { id: true, name: true } },
        equipment: { select: { id: true, serialNumber: true, label: true } }
      }
    });
  }

  async findOne(id: string, scope?: { clientId: string }) {
    const ticket = await this.prisma.ticket.findUnique({
      where: { id },
      include: {
        client: { select: { id: true, name: true } },
        equipment: { select: { id: true, serialNumber: true, label: true } }
      }
    });

    if (!ticket) {
      throw new NotFoundException("Ticket introuvable");
    }
    if (scope?.clientId && ticket.clientId !== scope.clientId) {
      throw new NotFoundException("Ticket introuvable");
    }

    return ticket;
  }

  async updateStatus(id: string, dto: UpdateTicketStatusDto, scope?: { clientId: string }) {
    const ticket = await this.findOne(id, scope);
    const updated = await this.prisma.ticket.update({
      where: { id },
      data: {
        status: dto.status,
        ...(dto.status === TicketStatus.CLOSED
          ? { resolvedAt: new Date(), ackAt: ticket.ackAt ?? new Date() }
          : {}),
        ...(dto.status !== TicketStatus.OPEN && dto.status !== TicketStatus.CLOSED && !ticket.ackAt
          ? { ackAt: new Date() }
          : {})
      }
    });
    if (ticket.status !== TicketStatus.ESCALATED && dto.status === TicketStatus.ESCALATED) {
      await this.notificationService.notify({
        type: "TICKET_ESCALATION",
        message: `[${ticket.contractPriority}] ${ticket.title} - ticket escalade`,
        metadata: {
          ticketId: ticket.id,
          clientId: ticket.clientId,
          fromStatus: ticket.status,
          toStatus: dto.status
        }
      });
    }
    return updated;
  }

  async escalate(id: string, reason?: string) {
    const ticket = await this.findOne(id);
    const updated = await this.prisma.ticket.update({
      where: { id },
      data: {
        status: TicketStatus.ESCALATED,
        ackAt: ticket.ackAt ?? new Date()
      }
    });
    if (ticket.status !== TicketStatus.ESCALATED) {
      await this.notificationService.notify({
        type: "TICKET_ESCALATION",
        message: `[${ticket.contractPriority}] ${ticket.title} - ticket escalade`,
        metadata: {
          ticketId: ticket.id,
          clientId: ticket.clientId,
          fromStatus: ticket.status,
          toStatus: TicketStatus.ESCALATED,
          reason: reason ?? null
        }
      });
    }
    return updated;
  }

  async assignEngineer(id: string, dto: AssignTicketDto) {
    await this.findOne(id);
    if (dto.assignedEngineerId) {
      const engineer = await this.prisma.user.findFirst({
        where: {
          id: dto.assignedEngineerId,
          role: UserRole.ENGINEER,
          isActive: true
        },
        select: { id: true }
      });
      if (!engineer) {
        throw new BadRequestException("Ingenieur invalide ou inactif");
      }
    }

    return this.prisma.ticket.update({
      where: { id },
      data: { assignedEngineerId: dto.assignedEngineerId ?? null }
    });
  }

  private computeContractPriority(impact: IncidentImpact, urgency: IncidentUrgency): ContractPriority {
    if (impact === IncidentImpact.HIGH && urgency === IncidentUrgency.URGENT) {
      return ContractPriority.P1;
    }
    if (impact === IncidentImpact.HIGH && urgency !== IncidentUrgency.LOW) {
      return ContractPriority.P2;
    }
    if (impact === IncidentImpact.HIGH && urgency === IncidentUrgency.LOW) {
      return ContractPriority.P2;
    }
    if (impact === IncidentImpact.MEDIUM && urgency === IncidentUrgency.URGENT) {
      return ContractPriority.P1;
    }
    if (impact === IncidentImpact.MEDIUM && urgency === IncidentUrgency.MEDIUM) {
      return ContractPriority.P2;
    }
    if (impact === IncidentImpact.MEDIUM && urgency === IncidentUrgency.LOW) {
      return ContractPriority.P3;
    }
    return ContractPriority.P3;
  }

  private computeGtiDueAt(priority: ContractPriority, reference: Date = new Date()) {
    const minutesByPriority: Record<ContractPriority, number> = {
      P1: 30,
      P2: 60,
      P3: 120
    };
    const dueDate = new Date(reference);
    dueDate.setMinutes(dueDate.getMinutes() + minutesByPriority[priority]);
    return dueDate;
  }

  private computeSlaDueAt(priority: ContractPriority, reference: Date = new Date()) {
    const hoursByPriority: Record<ContractPriority, number> = {
      P1: 2,
      P2: 5,
      P3: 8
    };

    const dueDate = new Date(reference);
    dueDate.setHours(dueDate.getHours() + hoursByPriority[priority]);
    return dueDate;
  }
}
