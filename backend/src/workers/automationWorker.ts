import { closeDatabase, getDatabase } from '../db/database';
import { config } from '../config';
import { drainAvailableJobs, processNextJob } from '../automation/engine/jobRunner';
import { ensureDefaultBots, recoverAbandonedJobs } from '../automation/engine/jobQueue';
import { recordWorkerHeartbeat } from '../automation/engine/workerHeartbeat';
import { logger } from '../utils/logger';
import { runMaintenanceTick } from '../automation/engine/jobScheduler';

let stopping = false;

async function main(): Promise<void> {
  getDatabase();
  ensureDefaultBots();
  recordWorkerHeartbeat();
  const recovered = recoverAbandonedJobs(Math.ceil(config.automationJobTimeoutMs / 60000));
  if (recovered) logger.warn(`Recovered ${recovered} abandoned automation job(s).`);
  if (config.autoApproveDemo) {
    logger.warn('AUTO_APPROVE_DEMO is enabled. Human approval steps will be simulated; do not use this in production.');
  }
  if (config.autoApprovalEnabled) {
    logger.warn(
      `AUTO_APPROVAL_ENABLED is active (min confidence ${(config.autoApprovalMinConfidence * 100).toFixed(0)}%, ` +
      `types: ${config.autoApprovalDocumentTypes.join(', ')}). Validated requests will be approved without human decisions.`
    );
  }

  if (process.argv.includes('--once')) {
    const count = await drainAvailableJobs(100);
    logger.info(`Automation worker processed ${count} job(s).`);
    closeDatabase();
    return;
  }

  logger.info(`IU-DWAS automation worker online (poll ${config.automationPollMs}ms).`);
  let nextMaintenanceAt = 0;
  let nextHeartbeatAt = 0;
  while (!stopping) {
    if (Date.now() >= nextHeartbeatAt) {
      recordWorkerHeartbeat();
      nextHeartbeatAt = Date.now() + 10_000;
    }
    if (Date.now() >= nextMaintenanceAt) {
      try {
        const maintenance = runMaintenanceTick();
        if (maintenance.recovered || maintenance.reminders || maintenance.archived || maintenance.leaveReminders || maintenance.autoApproved || maintenance.requeuedValidations) {
          logger.info(
            `Worker maintenance: ${maintenance.recovered} recovered, ${maintenance.reminders} SLA reminder(s), ` +
            `${maintenance.archived} archive job(s), ${maintenance.leaveReminders} leave reminder(s), ` +
            `${maintenance.autoApproved} policy approval(s), ${maintenance.requeuedValidations} validation recovery job(s).`
          );
        }
      } catch (error: any) {
        logger.error('Worker maintenance tick failed; continuing:', error?.stack || error);
      }
      nextMaintenanceAt = Date.now() + 5 * 60 * 1000;
    }
    try {
      const processed = await processNextJob();
      if (!processed) await new Promise((resolve) => setTimeout(resolve, config.automationPollMs));
    } catch (error: any) {
      logger.error('Worker job loop failed; continuing:', error?.stack || error);
      await new Promise((resolve) => setTimeout(resolve, config.automationPollMs));
    }
  }
  closeDatabase();
}

process.on('SIGTERM', () => { stopping = true; });
process.on('SIGINT', () => { stopping = true; });

main().catch((error) => {
  logger.error('Automation worker terminated:', error?.stack || error);
  closeDatabase();
  process.exitCode = 1;
});
