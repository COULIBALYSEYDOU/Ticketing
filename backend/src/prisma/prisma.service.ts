import { Injectable, OnModuleInit } from "@nestjs/common";
import { PrismaClient } from "@prisma/client";

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit {
  async onModuleInit() {
    // Prisma peut échouer au démarrage si la DB n'est pas encore jointe.
    // On retry pour éviter que toute l'application crash.
    const maxAttempts = 10;
    let lastError: unknown;

    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      try {
        await this.$connect();
        return;
      } catch (error) {
        lastError = error;
        const backoffMs = 300 * attempt;
        // eslint-disable-next-line no-console
        console.warn(`[prisma] connect attempt ${attempt}/${maxAttempts} failed: ${String(error)}`);
        await new Promise((r) => setTimeout(r, backoffMs));
      }
    }

    // eslint-disable-next-line no-console
    console.error(`[prisma] unable to connect after ${maxAttempts} attempts.`);
    // Ne pas throw: on laisse l'app démarrer et les requêtes échoueront si nécessaire.
  }
}
