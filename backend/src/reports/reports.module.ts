import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module";
import { ReportsController } from "./reports.controller";
import { ReportsService } from "./reports.service";
import { SlaProbeScheduler } from "./sla-probe.scheduler";

@Module({
  imports: [AuthModule],
  controllers: [ReportsController],
  providers: [ReportsService, SlaProbeScheduler]
})
export class ReportsModule {}
