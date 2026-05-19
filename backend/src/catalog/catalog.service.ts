import { BadRequestException, Injectable } from "@nestjs/common";
import { Prisma } from "@prisma/client";
import { PrismaService } from "../prisma/prisma.service";
import { CreateClientDto } from "./dto/create-client.dto";

@Injectable()
export class CatalogService {
  constructor(private readonly prisma: PrismaService) {}

  async createClient(dto: CreateClientDto) {
    try {
      return await this.prisma.client.create({
        data: {
          name: dto.name.trim(),
          email: dto.email.trim(),
          phone: dto.phone?.trim() || null
        },
        select: {
          id: true,
          name: true,
          email: true
        }
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === "P2002" &&
        Array.isArray(error.meta?.target) &&
        error.meta.target.includes("email")
      ) {
        throw new BadRequestException("Un client avec cet e-mail existe deja.");
      }
      throw error;
    }
  }

  findClients(scope?: { clientId: string }) {
    return this.prisma.client.findMany({
      where: scope?.clientId ? { id: scope.clientId } : undefined,
      orderBy: { name: "asc" },
      select: {
        id: true,
        name: true,
        email: true
      }
    });
  }

  findEngineers() {
    return this.prisma.user.findMany({
      where: {
        role: "ENGINEER",
        isActive: true
      },
      orderBy: { fullName: "asc" },
      select: {
        id: true,
        fullName: true,
        email: true
      }
    });
  }

  findEquipments(queryClientId?: string, scope?: { clientId: string }) {
    const clientFilter = scope?.clientId ?? queryClientId;
    return this.prisma.equipment.findMany({
      where: clientFilter ? { clientId: clientFilter } : undefined,
      orderBy: { serialNumber: "asc" },
      select: {
        id: true,
        serialNumber: true,
        label: true,
        clientId: true
      }
    });
  }
}
