import { Controller, Get, Param, Req, UseGuards } from "@nestjs/common";
import { UserRole } from "@prisma/client";
import type { Request } from "express";
import type { AccessTokenPayload } from "../auth/auth.service";
import { Roles } from "../auth/decorators/roles.decorator";
import { JwtAuthGuard } from "../auth/guards/jwt-auth.guard";
import { RolesGuard } from "../auth/guards/roles.guard";
import { AuditService } from "./audit.service";

type AuthedRequest = Request & { user: AccessTokenPayload };

@Controller("audit")
@UseGuards(JwtAuthGuard, RolesGuard)
export class AuditController {
  constructor(private readonly auditService: AuditService) {}

  @Get(":entity/:entityId")
  @Roles(UserRole.SUPER_ADMIN, UserRole.ENGINEER, UserRole.COMMERCIAL, UserRole.CLIENT)
  findByEntity(@Req() req: AuthedRequest, @Param("entity") entity: string, @Param("entityId") entityId: string) {
    return this.auditService.findByEntity(entity, entityId, req.user);
  }
}
