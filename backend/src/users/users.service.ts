import { BadRequestException, Injectable, NotFoundException } from "@nestjs/common";
import { UserRole } from "@prisma/client";
import { hash } from "bcryptjs";
import { PrismaService } from "../prisma/prisma.service";
import { CreateUserDto } from "./dto/create-user.dto";

@Injectable()
export class UsersService {
  constructor(private readonly prisma: PrismaService) {}

  findAll() {
    return this.prisma.user.findMany({
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        fullName: true,
        email: true,
        role: true,
        clientId: true,
        isActive: true,
        createdAt: true
      }
    });
  }

  findEngineers() {
    return this.prisma.user.findMany({
      where: { role: UserRole.ENGINEER, isActive: true },
      orderBy: { fullName: "asc" },
      select: { id: true, fullName: true, email: true, role: true }
    });
  }

  async create(dto: CreateUserDto) {
    const exists = await this.prisma.user.findUnique({
      where: { email: dto.email },
      select: { id: true }
    });
    if (exists) {
      throw new BadRequestException("Un utilisateur existe deja avec cet email");
    }
    if (dto.clientId) {
      if (dto.role !== UserRole.CLIENT) {
        throw new BadRequestException("clientId est reserve aux comptes role CLIENT");
      }
      const client = await this.prisma.client.findUnique({
        where: { id: dto.clientId },
        select: { id: true }
      });
      if (!client) {
        throw new BadRequestException("Client catalogue introuvable pour clientId");
      }
    }
    const passwordHash = await hash(dto.password, 10);
    return this.prisma.user.create({
      data: {
        fullName: dto.fullName,
        email: dto.email,
        password: passwordHash,
        role: dto.role,
        ...(dto.clientId ? { clientId: dto.clientId } : {})
      },
      select: {
        id: true,
        fullName: true,
        email: true,
        role: true,
        clientId: true,
        isActive: true,
        createdAt: true
      }
    });
  }

  async setActive(id: string, isActive: boolean) {
    await this.ensureUserExists(id);
    return this.prisma.user.update({
      where: { id },
      data: { isActive },
      select: {
        id: true,
        fullName: true,
        email: true,
        role: true,
        isActive: true
      }
    });
  }

  async remove(id: string) {
    await this.ensureUserExists(id);
    await this.prisma.user.delete({ where: { id } });
    return { success: true };
  }

  private async ensureUserExists(id: string) {
    const user = await this.prisma.user.findUnique({
      where: { id },
      select: { id: true }
    });
    if (!user) {
      throw new NotFoundException("Utilisateur introuvable");
    }
  }
}
