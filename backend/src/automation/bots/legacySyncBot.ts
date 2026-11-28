import { AutomationBotModule } from '../engine/types';
import { syncLegacyRecord } from '../browser/legacyPortalAutomation';
import { recordAuditLog } from '../../middleware/audit.middleware';

/**
 * Optional external-system adapter. It is disabled by default and deliberately
 * refuses to run without an explicit external target and bot credential setup.
 * This prevents decorative/fake browser automation and accidental credential use.
 */
export const legacySyncBot: AutomationBotModule = {
  type: 'LEGACY_SYNC',
  async execute({ payload, log }) {
    if (!process.env.LEGACY_PORTAL_URL || !process.env.LEGACY_BOT_USERNAME || !process.env.LEGACY_BOT_PASSWORD) {
      throw new Error('Legacy synchronization is not configured. Set the authorized portal URL and dedicated bot credentials.');
    }
    if (!payload.approvedBy || !payload.recordId) {
      throw new Error('Legacy synchronization requires an authorized approval and target record id');
    }
    log(`Synchronizing authorized external record ${payload.recordId}`);
    const result = await syncLegacyRecord({
      recordId: payload.recordId,
      approvedBy: payload.approvedBy,
      data: payload.data || {},
    });
    recordAuditLog(payload.approvedBy, 'LEGACY_RECORD_SYNCHRONIZED', 'EXTERNAL_RECORD', payload.recordId, null, 'IU-DWAS Playwright Worker', {
      result: result.resultText,
    });
    log('External portal returned a verified success result');
    return result;
  },
};
