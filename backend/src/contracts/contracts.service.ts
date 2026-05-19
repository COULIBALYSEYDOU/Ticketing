import { BadRequestException, Injectable, NotFoundException } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import { CreateContractDto } from "./dto/create-contract.dto";
import { RenewContractDto } from "./dto/renew-contract.dto";

@Injectable()
export class ContractsService {
  constructor(private readonly prisma: PrismaService) {}

  async create(dto: CreateContractDto) {
    const client = await this.prisma.client.findUnique({
      where: { id: dto.clientId },
      select: { id: true }
    });
    if (!client) {
      throw new NotFoundException("Client introuvable");
    }

    const validFrom = new Date(dto.validFrom);
    const validTo = new Date(dto.validTo);
    this.ensureValidDates(validFrom, validTo);

    return this.prisma.contract.create({
      data: {
        contractNumber: dto.contractNumber,
        clientId: dto.clientId,
        validFrom,
        validTo
      },
      include: {
        client: { select: { id: true, name: true, email: true } }
      }
    });
  }

  findAll(scope?: { clientId: string }) {
    return this.prisma.contract.findMany({
      where: scope?.clientId ? { clientId: scope.clientId } : undefined,
      orderBy: { createdAt: "desc" },
      include: {
        client: { select: { id: true, name: true, email: true } }
      }
    });
  }

  async renew(id: string, dto: RenewContractDto) {
    const contract = await this.prisma.contract.findUnique({
      where: { id },
      select: { id: true }
    });
    if (!contract) {
      throw new NotFoundException("Contrat introuvable");
    }

    const validFrom = new Date(dto.validFrom);
    const validTo = new Date(dto.validTo);
    this.ensureValidDates(validFrom, validTo);

    return this.prisma.contract.update({
      where: { id },
      data: { validFrom, validTo },
      include: {
        client: { select: { id: true, name: true, email: true } }
      }
    });
  }

  private ensureValidDates(validFrom: Date, validTo: Date) {
    if (Number.isNaN(validFrom.getTime()) || Number.isNaN(validTo.getTime())) {
      throw new BadRequestException("Dates invalides");
    }
    if (validFrom >= validTo) {
      throw new BadRequestException("La date de fin doit etre apres la date de debut");
    }
  }
}
