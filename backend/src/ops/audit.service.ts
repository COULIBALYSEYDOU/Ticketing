import { ForbiddenException, Injectable, NotFoundException } from "@nestjs/common";
import { UserRole } from "@prisma/client";
import { appendFile, mkdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import type { AccessTokenPayload } from "../auth/auth.service";
import { PrismaService } from "../prisma/prisma.service";

type AuditEvent = {
  actorId?: string;
  action: string;
  entity: string;
  entityId: string;
  details?: Record<string, unknown>;
};

export type AuditLogEntry = AuditEvent & {
  at: string;
};

@Injectable()
export class AuditService {
  private readonly logDir = join(process.cwd(), "runtime-logs");
  private readonly logFile = join(this.logDir, "audit.log.jsonl");

  constructor(private readonly prisma: PrismaService) {}

  async record(event: AuditEvent) {
    await mkdir(this.logDir, { recursive: true });
    const line = JSON.stringify({
      at: new Date().toISOString(),
      ...event
    });
    await appendFile(this.logFile, `${line}\n`, "utf-8");
  }

  async findByEntity(entity: string, entityId: string, viewer: AccessTokenPayload): Promise<AuditLogEntry[]> {
    await this.ensureClientAuditAccess(viewer, entity, entityId);
    try {
      const content = await readFile(this.logFile, "utf-8");
      return content
        .split("\n")
        .filter(Boolean)
        .map((line) => JSON.parse(line) as AuditLogEntry)
        .filter((entry) => entry.entity === entity && entry.entityId === entityId)
        .sort((a, b) => a.at.localeCompare(b.at));
    } catch {
      return [];
    }
  }

  private async ensureClientAuditAccess(
    viewer: AccessTokenPayload,
    entity: string,
    entityId: string
  ): Promise<void> {
    if (viewer.role !== UserRole.CLIENT) {
      return;
    }
    if (!viewer.clientId) {
      throw new ForbiddenException("Compte client sans rattachement catalogue");
    }
    const key = entity.trim();
    switch (key) {
      case "Ticket": {
        const row = await this.prisma.ticket.findUnique({
          where: { id: entityId },
          select: { clientId: true }
        });
        if (!row || row.clientId !== viewer.clientId) {
          throw new NotFoundException("Ressource introuvable");
        }
        return;
      }
      case "Maintenance": {
        const row = await this.prisma.maintenance.findUnique({
          where: { id: entityId },
          select: { clientId: true }
        });
        if (!row || row.clientId !== viewer.clientId) {
          throw new NotFoundException("Ressource introuvable");
        }
        return;
      }
      case "Contract": {
        const row = await this.prisma.contract.findUnique({
          where: { id: entityId },
          select: { clientId: true }
        });
        if (!row || row.clientId !== viewer.clientId) {
          throw new NotFoundException("Ressource introuvable");
        }
        return;
      }
      default:
        throw new NotFoundException("Ressource introuvable");
    }
  }
}
