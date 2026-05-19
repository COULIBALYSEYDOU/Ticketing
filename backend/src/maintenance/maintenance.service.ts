import { BadRequestException, ForbiddenException, Injectable, Logger, NotFoundException } from "@nestjs/common";
import { MaintenanceStatus, UserRole } from "@prisma/client";
import type { AccessTokenPayload } from "../auth/auth.service";
import { MailService } from "../mail/mail.service";
import { NotificationService } from "../ops/notification.service";
import { PrismaService } from "../prisma/prisma.service";
import { AssignMaintenanceDto } from "./dto/assign-maintenance.dto";
import { CreateMaintenanceDto } from "./dto/create-maintenance.dto";
import { UpdateMaintenanceStatusDto } from "./dto/update-maintenance-status.dto";

@Injectable()
export class MaintenanceService {
  private readonly logger = new Logger(MaintenanceService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly notificationService: NotificationService,
    private readonly mailService: MailService
  ) {}

  async create(dto: CreateMaintenanceDto, creator: AccessTokenPayload) {
    let clientId = dto.clientId;
    let assignedUserId = dto.assignedUserId ?? null;
    if (creator.role === UserRole.CLIENT) {
      if (!creator.clientId) {
        throw new ForbiddenException("Compte client sans rattachement catalogue");
      }
      if (dto.clientId !== creator.clientId) {
        throw new ForbiddenException(
          "Un compte client ne peut planifier une maintenance que pour l'organisation a laquelle il est rattache."
        );
      }
      clientId = creator.clientId;
      assignedUserId = null;
    }

    await this.ensureClientExists(clientId);
    if (dto.equipmentId) {
      await this.ensureEquipmentBelongsToClient(dto.equipmentId, clientId);
    }

    return this.prisma.maintenance.create({
      data: {
        type: dto.type,
        status: dto.status ?? "PLANNED",
        scheduledAt: new Date(dto.scheduledAt),
        clientId,
        equipmentId: dto.equipmentId ?? null,
        assignedUserId,
        reportPdfUrl: dto.reportPdfUrl ?? null
      }
    });
  }

  findAll(status?: MaintenanceStatus, scope?: { clientId: string }) {
    const where = {
      ...(status ? { status } : {}),
      ...(scope?.clientId ? { clientId: scope.clientId } : {})
    };
    return this.prisma.maintenance.findMany({
      where: Object.keys(where).length ? where : undefined,
      orderBy: { scheduledAt: "asc" }
    });
  }

  async findOne(id: string, scope?: { clientId: string }) {
    const maintenance = await this.prisma.maintenance.findUnique({
      where: { id }
    });
    if (!maintenance) {
      throw new NotFoundException("Maintenance introuvable");
    }
    if (scope?.clientId && maintenance.clientId !== scope.clientId) {
      throw new NotFoundException("Maintenance introuvable");
    }
    return maintenance;
  }

  async updateStatus(id: string, dto: UpdateMaintenanceStatusDto, scope?: { clientId: string }) {
    const maintenance = await this.findOne(id, scope);
    const updated = await this.prisma.maintenance.update({
      where: { id },
      data: {
        status: dto.status,
        performedAt: dto.performedAt ? new Date(dto.performedAt) : undefined,
        reportPdfUrl: dto.reportPdfUrl
      }
    });
    if (maintenance.status !== MaintenanceStatus.DONE && dto.status === MaintenanceStatus.DONE) {
      await this.notificationService.notify({
        type: "MAINTENANCE_DONE",
        message: `Maintenance terminee (${maintenance.type})`,
        metadata: {
          maintenanceId: maintenance.id,
          clientId: maintenance.clientId,
          fromStatus: maintenance.status,
          toStatus: dto.status
        }
      });

      const client = await this.prisma.client.findUnique({
        where: { id: maintenance.clientId },
        select: { name: true, email: true }
      });
      const performedAtIso = updated.performedAt?.toISOString() ?? null;
      void this.mailService
        .sendMaintenanceDone({
          maintenanceId: updated.id,
          maintenanceType: maintenance.type,
          clientName: client?.name ?? maintenance.clientId,
          clientEmail: client?.email,
          scheduledAt: maintenance.scheduledAt.toISOString(),
          performedAt: performedAtIso,
          reportPdfUrl: updated.reportPdfUrl ?? null
        })
        .catch((error) => {
          this.logger.warn(
            `Notification mail maintenance non envoyee pour ${updated.id}: ${(error as Error).message}`
          );
        });
    }
    return updated;
  }

  async assignEngineer(id: string, dto: AssignMaintenanceDto) {
    await this.ensureMaintenanceExists(id);
    if (dto.assignedUserId) {
      const engineer = await this.prisma.user.findFirst({
        where: {
          id: dto.assignedUserId,
          role: UserRole.ENGINEER,
          isActive: true
        },
        select: { id: true }
      });
      if (!engineer) {
        throw new BadRequestException("Ingenieur invalide ou inactif");
      }
    }

    return this.prisma.maintenance.update({
      where: { id },
      data: { assignedUserId: dto.assignedUserId ?? null }
    });
  }

  private async ensureClientExists(clientId: string) {
    const client = await this.prisma.client.findUnique({
      where: { id: clientId },
      select: { id: true }
    });
    if (!client) {
      throw new NotFoundException("Client introuvable");
    }
  }

  private async ensureEquipmentBelongsToClient(equipmentId: string, clientId: string) {
    const equipment = await this.prisma.equipment.findFirst({
      where: { id: equipmentId, clientId },
      select: { id: true }
    });
    if (!equipment) {
      throw new BadRequestException("L'equipement ne correspond pas au client");
    }
  }

  private async ensureMaintenanceExists(id: string) {
    const maintenance = await this.prisma.maintenance.findUnique({
      where: { id },
      select: { id: true }
    });
    if (!maintenance) {
      throw new NotFoundException("Maintenance introuvable");
    }
  }
}
