import { BadRequestException, Body, Controller, Post, UseGuards } from "@nestjs/common";
import { UserRole } from "@prisma/client";
import { Roles } from "../auth/decorators/roles.decorator";
import { JwtAuthGuard } from "../auth/guards/jwt-auth.guard";
import { RolesGuard } from "../auth/guards/roles.guard";
import { MailService } from "./mail.service";

/**
 * Endpoint de debug pour valider la configuration SMTP en production
 * sans avoir a creer un ticket. Reserve aux SUPER_ADMIN.
 *
 * Usage :
 *   POST /api/mail/test
 *   { "to": "destinataire@example.com" }
 */
@Controller("mail")
export class MailController {
  constructor(private readonly mailService: MailService) {}

  @Post("test")
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.SUPER_ADMIN)
  async test(@Body() body: { to?: string }) {
    const to = body?.to?.trim();
    if (!to || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to)) {
      throw new BadRequestException("Champ 'to' requis (adresse email valide)");
    }
    const result = await this.mailService.sendTestEmail(to);
    if (!result.ok) {
      // On renvoie 200 quand meme avec ok=false pour que le frontend puisse afficher l erreur
      return { ok: false, error: result.error };
    }
    return { ok: true, messageId: result.messageId };
  }
}
