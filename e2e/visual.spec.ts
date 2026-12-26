import { expect, type Page, test } from '@playwright/test';
import { hostRoom } from './helpers';

const PREVIEWS = ['podium', 'awards', 'recap', 'vote-tally', 'vote-ejected', 'card-back', 'card-crew', 'card-imposter', 'clues'];

/** Reduced motion still fades things in on staggered delays; let every entrance finish first. */
async function settle(page: Page) {
  await page.waitForLoadState('networkidle');
  await page.waitForTimeout(4_500);
}

test.describe('visual @visual', () => {
  test.beforeEach(({}, testInfo) => {
    test.skip(testInfo.project.name === 'tv', 'TV has its own visual test');
  });

  for (const route of ['/', '/how', '/trophies', '/credits']) {
    test(`page ${route}`, async ({ page }) => {
      await page.goto(route);
      await settle(page);
      await expect(page).toHaveScreenshot(`page${route === '/' ? '-home' : route.replace('/', '-')}.png`, { fullPage: true });
    });
  }

  for (const scene of PREVIEWS) {
    test(`scene ${scene}`, async ({ page }) => {
      await page.goto(`/__preview/${scene}`);
      await settle(page);
      await expect(page).toHaveScreenshot(`scene-${scene}.png`, { fullPage: true });
    });
  }

  test('lobby and settings', async ({ page }) => {
    await hostRoom(page, 'Ann');
    await settle(page);
    const code = page.getByRole('button', { name: /Room code/ });
    await expect(page).toHaveScreenshot('lobby.png', { mask: [code] });
    await page.getByRole('button', { name: /Edit/ }).click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await page.waitForTimeout(600);
    await expect(page).toHaveScreenshot('settings.png');
  });
});
