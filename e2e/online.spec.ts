import { expect, test } from '@playwright/test';
import {
  AVATARS,
  allReady,
  castVotes,
  closeSettings,
  hostRoom,
  joinRoom,
  newPage,
  openSettings,
  pick,
  playTypedTurns,
  readCards,
  type Seat,
} from './helpers';

test.describe('online room', () => {
  test('a full typed game: lobby → clues → vote → last chance → podium → rematch', async ({ page, browser }, testInfo) => {
    const code = await hostRoom(page, 'Ann');
    const ben = await newPage(browser, testInfo);
    const cat = await newPage(browser, testInfo);
    await joinRoom(ben, code, 'Ben', AVATARS[1] as string);
    await joinRoom(cat, code, 'Cat', AVATARS[2] as string);

    // A TV joins as a display; it never counts as a player.
    const tv = await newPage(browser, testInfo, { viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1, isMobile: false, hasTouch: false });
    await tv.goto(`/tv/${code}`);
    await expect(tv.getByText(code, { exact: true })).toBeVisible();
    await expect(page.getByText('TV on')).toBeVisible();

    // Refreshing keeps your seat (same browser identity).
    await cat.reload();
    await expect(cat.getByRole('heading', { name: /Players/ })).toContainText('3/12');

    await openSettings(page);
    await pick(page, 'Minimum turn time', 'Off');
    await pick(page, 'Turn time limit', 'Off');
    await pick(page, 'Last chance', 'Pick from 8');
    await page.getByRole('button', { name: 'Fewer rounds' }).click();
    await closeSettings(page);
    await expect(ben.getByText('1 round')).toBeVisible();

    await page.getByRole('button', { name: /Start game/ }).click();
    const seats: Seat[] = [
      { page, name: 'Ann' },
      { page: ben, name: 'Ben' },
      { page: cat, name: 'Cat' },
    ];
    const { imposters, crew, word } = await readCards(seats);
    expect(imposters).toHaveLength(1);
    expect(word).toBeTruthy();
    const imposter = imposters[0] as Seat;
    // The secret word must never reach the imposter or the TV.
    expect(await imposter.page.content()).not.toContain(`>${word}<`);
    expect(await tv.content()).not.toContain(`>${word}<`);
    await expect(tv.getByRole('heading', { name: 'Check your secret cards!' })).toBeVisible();

    await allReady(seats);
    await playTypedTurns(seats);
    await expect(tv.getByRole('heading', { name: 'Discuss!' })).toBeVisible();
    await expect(tv.getByText('zzclue1')).toBeVisible();

    for (const s of seats) await s.page.getByRole('button', { name: /Ready to vote/ }).click();
    await expect(page.getByRole('heading', { name: 'Who is the imposter?' })).toBeVisible();
    const scapegoat = crew[0] as Seat;
    await castVotes(seats, (s) => (s === imposter ? scapegoat.name : imposter.name));

    // Last chance: the imposter picks a wrong word.
    await expect(imposter.page.getByRole('heading', { name: /One last chance/ })).toBeVisible({ timeout: 30_000 });
    await expect(tv.getByRole('heading', { name: /gets one last chance!/ })).toBeVisible();
    const options = imposter.page.locator('section').getByRole('button');
    const labels = await options.allTextContents();
    const wrong = labels.map((l) => l.trim()).find((l) => l && l !== word) as string;
    await imposter.page.getByRole('button', { name: wrong, exact: true }).click();

    for (const s of seats) await expect(s.page.getByRole('heading', { name: 'Crew wins!' })).toBeVisible({ timeout: 20_000 });
    await expect(tv.getByRole('heading', { name: 'Crew wins!' })).toBeVisible();
    await expect(page.getByText(word as string).first()).toBeVisible();

    await ben.getByRole('radio', { name: /Scoreboard/ }).click();
    await expect(ben.getByRole('list', { name: 'Podium' })).toBeVisible();

    await page.getByRole('button', { name: /Play again/ }).click();
    for (const s of seats) await expect(s.page.getByRole('heading', { name: 'Your secret card' })).toBeVisible();
  });

  test('joining an unknown room shows a friendly error', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('button', { name: 'Edit your name and emoji' }).click();
    await page.getByPlaceholder('e.g. Maya').fill('Zed');
    await page.getByRole('button', { name: "Let's go" }).click();
    await page.getByLabel('Room code').fill('QQQQ');
    await page.getByRole('button', { name: 'Join', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Room not found' })).toBeVisible();
  });
});
