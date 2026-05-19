import { createHash, randomBytes } from "node:crypto";

import { Injectable, UnauthorizedException } from "@nestjs/common";
import { UserRole } from "@prisma/client";
import { compare } from "bcryptjs";
import { sign, verify } from "jsonwebtoken";
import { PrismaService } from "../prisma/prisma.service";

const REFRESH_TOKEN_BYTES = 32;
const REFRESH_EXPIRY_MS = 30 * 24 * 60 * 60 * 1000;

export type AccessTokenPayload = {
  sub: string;
  email: string;
  role: UserRole;
  /** Present pour les comptes CLIENT rattaches a un client catalogue. */
  clientId?: string | null;
};

@Injectable()
export class AuthService {
  constructor(private readonly prisma: PrismaService) {}

  async login(email: string, password: string) {
    const user = await this.prisma.user.findUnique({
      where: { email },
      select: {
        id: true,
        fullName: true,
        email: true,
        role: true,
        clientId: true,
        isActive: true,
        password: true
      }
    });
    if (!user || !user.isActive) {
      throw new UnauthorizedException("Identifiants invalides");
    }
    const isPasswordValid = await compare(password, user.password);
    if (!isPasswordValid) {
      throw new UnauthorizedException("Identifiants invalides");
    }
    const accessToken = this.signAccessToken({
      sub: user.id,
      email: user.email,
      role: user.role,
      clientId: user.clientId ?? undefined
    });
    const refreshPlain = randomBytes(REFRESH_TOKEN_BYTES).toString("hex");
    const tokenHash = this.hashRefreshToken(refreshPlain);
    await this.prisma.refreshToken.create({
      data: {
        userId: user.id,
        tokenHash,
        expiresAt: new Date(Date.now() + REFRESH_EXPIRY_MS)
      }
    });
    return {
      accessToken,
      refreshToken: refreshPlain,
      user: {
        id: user.id,
        fullName: user.fullName,
        email: user.email,
        role: user.role,
        clientId: user.clientId
      }
    };
  }

  async refresh(refreshPlain: string) {
    const tokenHash = this.hashRefreshToken(refreshPlain);
    const row = await this.prisma.refreshToken.findUnique({
      where: { tokenHash },
      select: { id: true, userId: true, expiresAt: true }
    });
    if (!row || row.expiresAt < new Date()) {
      throw new UnauthorizedException("Refresh token invalide ou expire");
    }
    const user = await this.prisma.user.findUnique({
      where: { id: row.userId },
      select: {
        id: true,
        email: true,
        role: true,
        clientId: true,
        isActive: true
      }
    });
    if (!user || !user.isActive) {
      await this.prisma.refreshToken.deleteMany({ where: { id: row.id } });
      throw new UnauthorizedException("Utilisateur non autorise");
    }
    const newPlain = randomBytes(REFRESH_TOKEN_BYTES).toString("hex");
    const newHash = this.hashRefreshToken(newPlain);
    await this.prisma.$transaction([
      this.prisma.refreshToken.delete({ where: { id: row.id } }),
      this.prisma.refreshToken.create({
        data: {
          userId: user.id,
          tokenHash: newHash,
          expiresAt: new Date(Date.now() + REFRESH_EXPIRY_MS)
        }
      })
    ]);
    const accessToken = this.signAccessToken({
      sub: user.id,
      email: user.email,
      role: user.role,
      clientId: user.clientId ?? undefined
    });
    return { accessToken, refreshToken: newPlain };
  }

  async revokeAllRefreshTokensForUser(userId: string) {
    await this.prisma.refreshToken.deleteMany({ where: { userId } });
  }

  verifyAccessToken(token: string): AccessTokenPayload {
    try {
      return verify(token, this.getJwtSecret()) as AccessTokenPayload;
    } catch {
      throw new UnauthorizedException("Token invalide");
    }
  }

  async getMe(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        fullName: true,
        email: true,
        role: true,
        clientId: true,
        isActive: true
      }
    });
    if (!user || !user.isActive) {
      throw new UnauthorizedException("Utilisateur non autorise");
    }
    return user;
  }

  signAccessToken(payload: AccessTokenPayload) {
    return sign(payload, this.getJwtSecret(), { expiresIn: "8h" });
  }

  private getJwtSecret() {
    return process.env.JWT_SECRET ?? "change-me-in-production";
  }

  private hashRefreshToken(plain: string) {
    return createHash("sha256").update(plain, "utf8").digest("hex");
  }
}
