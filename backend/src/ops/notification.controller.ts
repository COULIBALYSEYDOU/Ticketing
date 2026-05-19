import { BadRequestException, Body, Controller, Get, Patch, Query, Req, UseGuards } from "@nestjs/common";
import { UserRole } from "@prisma/client";
import { Request } from "express";
import type { AccessTokenPayload } from "../auth/auth.service";
import { Roles } from "../auth/decorators/roles.decorator";
import { JwtAuthGuard } from "../auth/guards/jwt-auth.guard";
import { RolesGuard } from "../auth/guards/roles.guard";
import { NotificationService } from "./notification.service";

@Controller("notifications")
@UseGuards(JwtAuthGuard, RolesGuard)
export class NotificationController {
  constructor(private readonly notificationService: NotificationService) {}

  private parseIds(payload: unknown): string[] {
    if (typeof payload === "string") {
      return [payload];
    }
    if (Array.isArray(payload)) {
      return payload.filter((item): item is string => typeof item === "string");
    }
    return [];
  }

  @Get()
  @Roles(UserRole.SUPER_ADMIN, UserRole.ENGINEER, UserRole.COMMERCIAL, UserRole.CLIENT)
  list(
    @Req() request: Request & { user: AccessTokenPayload },
    @Query("type") type?: string,
    @Query("search") search?: string,
    @Query("includeRead") includeRead?: string,
    @Query("grouped") grouped?: string
  ) {
    const userId = request.user.sub;
    if (!userId) {
      return [];
    }
    return this.notificationService.list({
      userId,
      userRole: request.user.role,
      userEmail: request.user.email,
      type,
      search,
      includeRead: includeRead === "1",
      grouped: grouped === "0" ? false : true
    });
  }

  @Patch("read")
  @Roles(UserRole.SUPER_ADMIN, UserRole.ENGINEER, UserRole.COMMERCIAL, UserRole.CLIENT)
  async markAsRead(
    @Req() request: Request & { user: AccessTokenPayload },
    @Body("id") id?: string,
    @Body("ids") ids?: string[]
  ) {
    const parsedIds = this.parseIds(ids).concat(this.parseIds(id));
    if (parsedIds.length === 0) {
      throw new BadRequestException("id(s) de notification requis");
    }
    await this.notificationService.markAsRead(request.user.sub, parsedIds);
    return { success: true };
  }

  @Patch("unread")
  @Roles(UserRole.SUPER_ADMIN, UserRole.ENGINEER, UserRole.COMMERCIAL, UserRole.CLIENT)
  async markAsUnread(
    @Req() request: Request & { user: AccessTokenPayload },
    @Body("id") id?: string,
    @Body("ids") ids?: string[]
  ) {
    const parsedIds = this.parseIds(ids).concat(this.parseIds(id));
    if (parsedIds.length === 0) {
      throw new BadRequestException("id(s) de notification requis");
    }
    await this.notificationService.markAsUnread(request.user.sub, parsedIds);
    return { success: true };
  }
}
