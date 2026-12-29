// Each isolated browser context owns its own IndexedDB library.
export async function isolatedProfile(page) {
  await page.waitForFunction(() => window.bne?.library().ready);
}
