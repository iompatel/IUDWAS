import { Browser, chromium, Page } from 'playwright';

export async function withLegacyBrowser<T>(operation: (page: Page) => Promise<T>): Promise<T> {
  const options: Parameters<typeof chromium.launch>[0] = { headless: true };
  if (process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE) options.executablePath = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE;
  let browser: Browser | null = null;
  try {
    browser = await chromium.launch(options);
    const context = await browser.newContext({ ignoreHTTPSErrors: false, acceptDownloads: false });
    const page = await context.newPage();
    page.setDefaultTimeout(Number(process.env.LEGACY_RPA_TIMEOUT_MS || 30_000));
    return await operation(page);
  } finally {
    await browser?.close();
  }
}
