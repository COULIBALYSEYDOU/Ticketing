import { Body, Controller, Get, Post, Query, Req, UseGuards } from "@nestjs/common";
import { UserRole } from "@prisma/client";
import type { Request } from "express";
import type { AccessTokenPayload } from "../auth/auth.service";
import { prismaClientScopeForUser } from "../auth/access-scope.util";
import { Roles } from "../auth/decorators/roles.decorator";
import { JwtAuthGuard } from "../auth/guards/jwt-auth.guard";
import { RolesGuard } from "../auth/guards/roles.guard";
import { CatalogService } from "./catalog.service";
import { CreateClientDto } from "./dto/create-client.dto";

type AuthedRequest = Request & { user: AccessTokenPayload };

@Controller("catalog")
export class CatalogController {
  constructor(private readonly catalogService: CatalogService) {}

  @Post("clients")
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.SUPER_ADMIN, UserRole.ENGINEER, UserRole.COMMERCIAL)
  createClient(@Body() dto: CreateClientDto) {
    return this.catalogService.createClient(dto);
  }

  @Get("clients")
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.SUPER_ADMIN, UserRole.ENGINEER, UserRole.COMMERCIAL, UserRole.CLIENT)
  findClients(@Req() req: AuthedRequest) {
    return this.catalogService.findClients(prismaClientScopeForUser(req.user));
  }

  @Get("engineers")
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.SUPER_ADMIN, UserRole.ENGINEER, UserRole.COMMERCIAL)
  findEngineers() {
    return this.catalogService.findEngineers();
  }

  @Get("equipments")
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.SUPER_ADMIN, UserRole.ENGINEER, UserRole.COMMERCIAL, UserRole.CLIENT)
  findEquipments(@Req() req: AuthedRequest, @Query("clientId") clientId?: string) {
    return this.catalogService.findEquipments(clientId, prismaClientScopeForUser(req.user));
  }
}
