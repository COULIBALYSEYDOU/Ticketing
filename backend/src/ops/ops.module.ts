import { Global, Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module";
import { AuditController } from "./audit.controller";
import { NotificationController } from "./notification.controller";
import { AuditService } from "./audit.service";
import { NotificationService } from "./notification.service";

@Global()
@Module({
  imports: [AuthModule],
  controllers: [AuditController, NotificationController],
  providers: [AuditService, NotificationService],
  exports: [AuditService, NotificationService]
})
export class OpsModule {}
