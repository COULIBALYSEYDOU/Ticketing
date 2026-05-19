import { Injectable, Logger } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { Cron, CronExpression } from "@nestjs/schedule";
import { ReportsService } from "./reports.service";

/**
 * Sonde SLA periodique (phase 3) : genere les notifications proactives sans ouvrir le dashboard.
 */
@Injectable()
export class SlaProbeScheduler {
  private readonly logger = new Logger(SlaProbeScheduler.name);

  constructor(
    private readonly reports: ReportsService,
    private readonly config: ConfigService
  ) {}

  @Cron(CronExpression.EVERY_5_MINUTES)
  async runSlaProbe(): Promise<void> {
    const enabled = this.config.get<string>("SLA_CRON_ENABLED", "true");
    if (enabled === "0" || enabled.toLowerCase() === "false") {
      return;
    }
    const limit = Number.parseInt(this.config.get<string>("SLA_CRON_LIMIT", "50"), 10);
    const warningMinutes = Number.parseInt(this.config.get<string>("SLA_CRON_WARNING_MINUTES", "120"), 10);
    const safeLimit = Number.isNaN(limit) ? 50 : Math.min(Math.max(limit, 1), 50);
    const safeWarning = Number.isNaN(warningMinutes) ? 120 : Math.min(Math.max(warningMinutes, 5), 1440);
    try {
      const report = await this.reports.getTicketsAtRisk(safeLimit, safeWarning);
      this.logger.debug(
        `Sonde SLA cron: ${report.totalAtRisk} ticket(s) a risque (seuil ${safeWarning} min, limite ${safeLimit}).`
      );
    } catch (error) {
      this.logger.warn(`Sonde SLA cron en echec: ${(error as Error).message}`);
    }
  }
}
