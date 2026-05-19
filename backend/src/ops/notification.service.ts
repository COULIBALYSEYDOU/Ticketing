import { Injectable, Logger } from "@nestjs/common";
import { UserRole } from "@prisma/client";
import { appendFile, mkdir, readFile, writeFile } from "node:fs/promises";
import { createHash, randomUUID } from "node:crypto";
import { join } from "node:path";
import { PrismaService } from "../prisma/prisma.service";

type NotificationPayload = {
  type: string;
  recipient?: string;
  message: string;
  metadata?: Record<string, unknown>;
};

export type NotificationLogEntry = NotificationPayload & {
  id: string;
  at: string;
  isRead: boolean;
  repeatCount?: number;
  sourceIds?: string[];
};

@Injectable()
export class NotificationService {
  private readonly logger = new Logger(NotificationService.name);
  private readonly logDir = join(process.cwd(), "runtime-logs");
  private readonly logFile = join(this.logDir, "notifications.log.jsonl");
  private readonly readDir = join(this.logDir, "notifications-read");

  constructor(private readonly prisma: PrismaService) {}

  private deriveId(entry: Omit<NotificationLogEntry, "id" | "isRead">): string {
    const basis = `${entry.at}|${entry.type}|${entry.message}|${JSON.stringify(entry.metadata ?? {})}`;
    return createHash("sha1").update(basis).digest("hex");
  }

  private readLogPath(userId: string): string {
    return join(this.readDir, `${userId}.log`);
  }

  private async readMarkedIds(userId: string): Promise<Set<string>> {
    try {
      const content = await readFile(this.readLogPath(userId), "utf-8");
      return new Set(content.split("\n").map((l) => l.trim()).filter(Boolean));
    } catch {
      return new Set();
    }
  }

  async notify(payload: NotificationPayload) {
    await mkdir(this.logDir, { recursive: true });
    const line = JSON.stringify({
      id: randomUUID(),
      at: new Date().toISOString(),
      ...payload
    });
    await appendFile(this.logFile, `${line}\n`, "utf-8");
    this.logger.log(`${payload.type}: ${payload.message}`);
  }

  async list(filter?: {
    userId: string;
    userRole?: UserRole;
    userEmail?: string;
    type?: string;
    search?: string;
    includeRead?: boolean;
    /** false = une ligne par evenement dans le log ; true (defaut) = regroupe par ticket/type */
    grouped?: boolean;
  }): Promise<NotificationLogEntry[]> {
    const userId = filter?.userId;
    if (!userId) {
      this.logger.warn("list notifications sans userId — aucun resultat");
      return [];
    }
    try {
      const content = await readFile(this.logFile, "utf-8");
      const markedIds = await this.readMarkedIds(userId);
      let entries = content
        .split("\n")
        .filter(Boolean)
        .map((line) => {
          const parsed = JSON.parse(line) as Partial<NotificationLogEntry> &
            Omit<NotificationLogEntry, "id" | "isRead">;
          const id = typeof parsed.id === "string" && parsed.id.length > 0 ? parsed.id : this.deriveId(parsed);
          return {
            ...parsed,
            id,
            isRead: markedIds.has(id)
          } as NotificationLogEntry;
        })
        .sort((a, b) => b.at.localeCompare(a.at));

      if (filter?.userRole === UserRole.CLIENT) {
        const user = await this.prisma.user.findUnique({
          where: { id: filter.userId },
          select: { clientId: true, email: true }
        });
        let linkedClientId = user?.clientId ?? null;
        if (!linkedClientId && filter.userEmail) {
          const client = await this.prisma.client.findFirst({
            where: { email: { equals: filter.userEmail, mode: "insensitive" } },
            select: { id: true }
          });
          linkedClientId = client?.id ?? null;
        }
        if (!linkedClientId) {
          return [];
        }
        entries = entries.filter(
          (entry) => typeof entry.metadata?.clientId === "string" && entry.metadata.clientId === linkedClientId
        );
      }

      const filtered = entries.filter((entry) => {
        if (entry.isRead && !filter?.includeRead) {
          return false;
        }
        const matchType = filter?.type ? entry.type === filter.type : true;
        const matchSearch = filter?.search
          ? entry.message.toLowerCase().includes(filter.search.toLowerCase())
          : true;
        return matchType && matchSearch;
      });

      if (filter?.grouped === false) {
        return filtered;
      }

      const grouped = new Map<string, NotificationLogEntry>();
      for (const entry of filtered) {
        const ticketId = typeof entry.metadata?.ticketId === "string" ? entry.metadata.ticketId : "";
        const key = ticketId ? `${entry.type}:${ticketId}` : `${entry.type}:${entry.message}`;
        const existing = grouped.get(key);
        if (!existing) {
          grouped.set(key, {
            ...entry,
            repeatCount: 1,
            sourceIds: [entry.id]
          });
          continue;
        }
        existing.repeatCount = (existing.repeatCount ?? 1) + 1;
        existing.sourceIds = [...(existing.sourceIds ?? [existing.id]), entry.id];
      }

      for (const g of grouped.values()) {
        const ids = g.sourceIds ?? [g.id];
        g.isRead = ids.every((nid) => markedIds.has(nid));
      }

      return [...grouped.values()].sort((a, b) => b.at.localeCompare(a.at));
    } catch {
      return [];
    }
  }

  async markAsRead(userId: string, ids: string[]) {
    const uniqueIds = [...new Set(ids.filter((id) => typeof id === "string" && id.length > 0))];
    if (uniqueIds.length === 0 || !userId) {
      return;
    }
    await mkdir(this.readDir, { recursive: true });
    await appendFile(this.readLogPath(userId), `${uniqueIds.join("\n")}\n`, "utf-8");
  }

  async markAsUnread(userId: string, ids: string[]) {
    const uniqueIds = [...new Set(ids.filter((id) => typeof id === "string" && id.length > 0))];
    if (uniqueIds.length === 0 || !userId) {
      return;
    }
    const markedIds = await this.readMarkedIds(userId);
    for (const id of uniqueIds) {
      markedIds.delete(id);
    }
    const content = [...markedIds].join("\n");
    await mkdir(this.readDir, { recursive: true });
    await writeFile(this.readLogPath(userId), content ? `${content}\n` : "", "utf-8");
  }
}
