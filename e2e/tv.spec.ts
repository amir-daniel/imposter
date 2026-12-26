import { expect, test } from '@playwright/test';
import { AVATARS, joinRoom, newPage } from './helpers';

test('TV creates a room, shows the code + QR, and the first phone becomes host', async ({ page, browser }, testInfo) => {
  test.skip(testInfo.project.name !== 'tv', 'TV layout runs on the 1080p TV project');
  await page.goto('/tv');
  await page.getByRole('button', { name: 'Start a new room' }).click();
  await page.waitForURL(/\/tv\/[A-Z]{4}$/);
  const code = page.url().split('/').pop() as string;
  await expect(page.getByText(code, { exact: true })).toBeVisible();
  await expect(page.getByRole('img', { name: /QR code/ })).toBeVisible();

  const phone = await newPage(browser, testInfo, { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await joinRoom(phone, code, 'Ann', AVATARS[0] as string);
  await expect(phone.getByRole('button', { name: /Start game/ })).toBeVisible();
  await expect(page.getByText('Ann').first()).toBeVisible();
  // Screenshot baselines are recorded on the dev machine; CI (Linux) renders fonts differently.
  if (process.env.CI) return;
  await expect(page).toHaveScreenshot('tv-lobby.png', {
    mask: [page.getByText(code, { exact: true }), page.getByRole('img', { name: /QR code/ }), page.getByText(/localhost/)],
  });
});
