import { ForbiddenException } from "@nestjs/common";
import { UserRole } from "@prisma/client";
import type { AccessTokenPayload } from "./auth.service";

/**
 * Filtre Prisma sur `clientId` pour les comptes CLIENT ; vue globale pour les autres roles.
 */
export function prismaClientScopeForUser(user: AccessTokenPayload): { clientId: string } | undefined {
  if (user.role === UserRole.CLIENT) {
    if (!user.clientId) {
      throw new ForbiddenException("Compte client sans rattachement catalogue");
    }
    return { clientId: user.clientId };
  }
  return undefined;
}
