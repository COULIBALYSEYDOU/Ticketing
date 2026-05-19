import { Body, Controller, Get, Param, Patch, Post, Query, Req, UseGuards } from "@nestjs/common";
import { MaintenanceStatus, UserRole } from "@prisma/client";
import type { Request } from "express";
import type { AccessTokenPayload } from "../auth/auth.service";
import { prismaClientScopeForUser } from "../auth/access-scope.util";
import { Roles } from "../auth/decorators/roles.decorator";
import { JwtAuthGuard } from "../auth/guards/jwt-auth.guard";
import { RolesGuard } from "../auth/guards/roles.guard";
import { AssignMaintenanceDto } from "./dto/assign-maintenance.dto";
import { CreateMaintenanceDto } from "./dto/create-maintenance.dto";
import { UpdateMaintenanceStatusDto } from "./dto/update-maintenance-status.dto";
import { MaintenanceService } from "./maintenance.service";

type AuthedRequest = Request & { user: AccessTokenPayload };

@Controller("maintenance")
export class MaintenanceController {
  constructor(private readonly maintenanceService: MaintenanceService) {}

  @Post()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.SUPER_ADMIN, UserRole.ENGINEER, UserRole.COMMERCIAL, UserRole.CLIENT)
  create(@Req() req: AuthedRequest, @Body() dto: CreateMaintenanceDto) {
    return this.maintenanceService.create(dto, req.user);
  }

  @Get()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.SUPER_ADMIN, UserRole.ENGINEER, UserRole.COMMERCIAL, UserRole.CLIENT)
  findAll(@Req() req: AuthedRequest, @Query("status") status?: MaintenanceStatus) {
    return this.maintenanceService.findAll(status, prismaClientScopeForUser(req.user));
  }

  @Get(":id")
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.SUPER_ADMIN, UserRole.ENGINEER, UserRole.COMMERCIAL, UserRole.CLIENT)
  findOne(@Req() req: AuthedRequest, @Param("id") id: string) {
    return this.maintenanceService.findOne(id, prismaClientScopeForUser(req.user));
  }

  @Patch(":id/status")
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.SUPER_ADMIN, UserRole.ENGINEER, UserRole.COMMERCIAL, UserRole.CLIENT)
  updateStatus(@Req() req: AuthedRequest, @Param("id") id: string, @Body() dto: UpdateMaintenanceStatusDto) {
    return this.maintenanceService.updateStatus(id, dto, prismaClientScopeForUser(req.user));
  }

  @Patch(":id/assign")
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.SUPER_ADMIN)
  assignEngineer(@Param("id") id: string, @Body() dto: AssignMaintenanceDto) {
    return this.maintenanceService.assignEngineer(id, dto);
  }
}
