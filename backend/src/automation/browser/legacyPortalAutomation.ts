import { URL } from 'url';
import { withLegacyBrowser } from './browserManager';

interface LegacySyncInput {
  recordId: string;
  approvedBy: string;
  data: Record<string, string | number | boolean>;
}

const required = (key: string): string => {
  const value = process.env[key];
  if (!value) throw new Error(`Legacy portal configuration ${key} is missing`);
  return value;
};

/**
 * Real Playwright adapter for an explicitly authorized external portal.
 * Selectors and field mappings are environment-controlled; callers can provide
 * values but can never inject arbitrary selectors, URLs, or credentials.
 */
export async function syncLegacyRecord(input: LegacySyncInput): Promise<{ recordId: string; resultText: string }> {
  const portalUrl = required('LEGACY_PORTAL_URL');
  const targetTemplate = required('LEGACY_RECORD_URL_TEMPLATE');
  const portalOrigin = new URL(portalUrl).origin;
  const targetUrl = targetTemplate.replace('{recordId}', encodeURIComponent(input.recordId));
  if (new URL(targetUrl).origin !== portalOrigin) throw new Error('Legacy record URL must use the configured portal origin');
  if (process.env.NODE_ENV === 'production' && new URL(portalUrl).protocol !== 'https:') {
    throw new Error('Legacy portal must use HTTPS in production');
  }

  let selectors: Record<string, string>;
  try { selectors = JSON.parse(required('LEGACY_FIELD_SELECTORS_JSON')); }
  catch { throw new Error('Legacy field selector mapping is invalid JSON'); }

  return withLegacyBrowser(async (page) => {
    await page.goto(portalUrl, { waitUntil: 'domcontentloaded' });
    await page.locator(required('LEGACY_USERNAME_SELECTOR')).fill(required('LEGACY_BOT_USERNAME'));
    await page.locator(required('LEGACY_PASSWORD_SELECTOR')).fill(required('LEGACY_BOT_PASSWORD'));
    await Promise.all([
      page.waitForLoadState('networkidle'),
      page.locator(required('LEGACY_LOGIN_SUBMIT_SELECTOR')).click(),
    ]);
    await page.goto(targetUrl, { waitUntil: 'networkidle' });

    for (const [key, value] of Object.entries(input.data || {})) {
      const selector = selectors[key];
      if (!selector) continue;
      const locator = page.locator(selector);
      if (typeof value === 'boolean') {
        if (value) await locator.check(); else await locator.uncheck();
      } else {
        await locator.fill(String(value));
      }
    }
    await Promise.all([
      page.waitForLoadState('networkidle'),
      page.locator(required('LEGACY_SAVE_SELECTOR')).click(),
    ]);
    const resultText = (await page.locator(required('LEGACY_SUCCESS_SELECTOR')).textContent())?.trim() || '';
    if (!resultText) throw new Error('External portal did not return a verifiable success result');
    return { recordId: input.recordId, resultText };
  });
}
