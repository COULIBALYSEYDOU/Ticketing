import { Body, Controller, Get, Param, Patch, Post, Req, UseGuards } from "@nestjs/common";
import { UserRole } from "@prisma/client";
import type { Request } from "express";
import type { AccessTokenPayload } from "../auth/auth.service";
import { prismaClientScopeForUser } from "../auth/access-scope.util";
import { Roles } from "../auth/decorators/roles.decorator";
import { JwtAuthGuard } from "../auth/guards/jwt-auth.guard";
import { RolesGuard } from "../auth/guards/roles.guard";
import { CreateContractDto } from "./dto/create-contract.dto";
import { RenewContractDto } from "./dto/renew-contract.dto";
import { ContractsService } from "./contracts.service";

type AuthedRequest = Request & { user: AccessTokenPayload };

@Controller("contracts")
export class ContractsController {
  constructor(private readonly contractsService: ContractsService) {}

  @Post()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.SUPER_ADMIN, UserRole.ENGINEER, UserRole.COMMERCIAL)
  create(@Body() dto: CreateContractDto) {
    return this.contractsService.create(dto);
  }

  @Get()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.SUPER_ADMIN, UserRole.ENGINEER, UserRole.COMMERCIAL, UserRole.CLIENT)
  findAll(@Req() req: AuthedRequest) {
    return this.contractsService.findAll(prismaClientScopeForUser(req.user));
  }

  @Patch(":id/renew")
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.SUPER_ADMIN, UserRole.ENGINEER, UserRole.COMMERCIAL)
  renew(@Param("id") id: string, @Body() dto: RenewContractDto) {
    return this.contractsService.renew(id, dto);
  }
}
