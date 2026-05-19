import { Body, Controller, Get, Param, Patch, Post, Query, Req, UseGuards } from "@nestjs/common";
import { TicketStatus, UserRole } from "@prisma/client";
import type { Request } from "express";
import type { AccessTokenPayload } from "../auth/auth.service";
import { prismaClientScopeForUser } from "../auth/access-scope.util";
import { Roles } from "../auth/decorators/roles.decorator";
import { JwtAuthGuard } from "../auth/guards/jwt-auth.guard";
import { RolesGuard } from "../auth/guards/roles.guard";
import { AssignTicketDto } from "./dto/assign-ticket.dto";
import { CreateTicketDto } from "./dto/create-ticket.dto";
import { EscalateTicketDto } from "./dto/escalate-ticket.dto";
import { UpdateTicketStatusDto } from "./dto/update-ticket-status.dto";
import { TicketsService } from "./tickets.service";

type AuthedRequest = Request & { user: AccessTokenPayload };

@Controller("tickets")
export class TicketsController {
  constructor(private readonly ticketsService: TicketsService) {}

  @Post()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.SUPER_ADMIN, UserRole.ENGINEER, UserRole.COMMERCIAL, UserRole.CLIENT)
  create(@Req() req: AuthedRequest, @Body() dto: CreateTicketDto) {
    return this.ticketsService.create(dto, req.user);
  }

  @Get()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.SUPER_ADMIN, UserRole.ENGINEER, UserRole.COMMERCIAL, UserRole.CLIENT)
  findAll(@Req() req: AuthedRequest, @Query("status") status?: TicketStatus) {
    return this.ticketsService.findAll(status, prismaClientScopeForUser(req.user));
  }

  @Get(":id")
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.SUPER_ADMIN, UserRole.ENGINEER, UserRole.COMMERCIAL, UserRole.CLIENT)
  findOne(@Req() req: AuthedRequest, @Param("id") id: string) {
    return this.ticketsService.findOne(id, prismaClientScopeForUser(req.user));
  }

  @Patch(":id/status")
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.SUPER_ADMIN, UserRole.ENGINEER, UserRole.COMMERCIAL, UserRole.CLIENT)
  updateStatus(@Req() req: AuthedRequest, @Param("id") id: string, @Body() dto: UpdateTicketStatusDto) {
    return this.ticketsService.updateStatus(id, dto, prismaClientScopeForUser(req.user));
  }

  @Patch(":id/assign")
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.SUPER_ADMIN, UserRole.ENGINEER)
  assignEngineer(@Param("id") id: string, @Body() dto: AssignTicketDto) {
    return this.ticketsService.assignEngineer(id, dto);
  }

  @Patch(":id/escalate")
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.SUPER_ADMIN, UserRole.ENGINEER)
  escalate(@Param("id") id: string, @Body() dto: EscalateTicketDto) {
    return this.ticketsService.escalate(id, dto.reason);
  }
}
