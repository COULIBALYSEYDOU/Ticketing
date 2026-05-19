import { Module } from "@nestjs/common";
import { ConfigModule } from "@nestjs/config";
import { ScheduleModule } from "@nestjs/schedule";
import { AppController } from "./app.controller";
import { AppService } from "./app.service";
import { PrismaModule } from "./prisma/prisma.module";
import { TicketsModule } from "./tickets/tickets.module";
import { CatalogModule } from "./catalog/catalog.module";
import { ContractsModule } from "./contracts/contracts.module";
import { ReportsModule } from "./reports/reports.module";
import { MaintenanceModule } from "./maintenance/maintenance.module";
import { AuthModule } from "./auth/auth.module";
import { UsersModule } from "./users/users.module";
import { OpsModule } from "./ops/ops.module";
import { MailModule } from "./mail/mail.module";

@Module({
  imports: [
    ScheduleModule.forRoot(),
    ConfigModule.forRoot({
      isGlobal: true,
      // Les .env sont charges dans main.ts (fusion racine + backend). Evite les conflits avec une cle SMTP vide.
      ignoreEnvFile: true
    }),
    PrismaModule,
    MailModule,
    TicketsModule,
    CatalogModule,
    ContractsModule,
    ReportsModule,
    MaintenanceModule,
    AuthModule,
    UsersModule,
    OpsModule
  ],
  controllers: [AppController],
  providers: [AppService]
})
export class AppModule {}
