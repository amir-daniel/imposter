import { expect, test } from '@playwright/test';
import { AVATARS, allReady, closeSettings, hostRoom, joinRoom, newPage, openSettings, pick, playTypedTurns, readCards, type Seat } from './helpers';

// Game-mode coverage doesn't depend on the device, so it runs on two engines only.
test.beforeEach(({}, testInfo) => {
  test.skip(!['desktop-chrome', 'iphone'].includes(testInfo.project.name), 'mode tests run on desktop Chrome and iPhone');
});

async function room(
  browser: import('@playwright/test').Browser,
  testInfo: import('@playwright/test').TestInfo,
  page: import('@playwright/test').Page,
) {
  const code = await hostRoom(page, 'Ann');
  const ben = await newPage(browser, testInfo);
  const cat = await newPage(browser, testInfo);
  await joinRoom(ben, code, 'Ben', AVATARS[1] as string);
  await joinRoom(cat, code, 'Cat', AVATARS[2] as string);
  const seats: Seat[] = [
    { page, name: 'Ann' },
    { page: ben, name: 'Ben' },
    { page: cat, name: 'Cat' },
  ];
  return seats;
}

async function sayClue(seats: Seat[]) {
  for (let i = 0; i < 40; i++) {
    for (const s of seats) {
      const done = s.page.getByRole('button', { name: 'I said it ✓' });
      if (await done.isVisible()) {
        await done.click();
        await expect(done).toBeHidden();
        return;
      }
    }
    await seats[0]?.page.waitForTimeout(150);
  }
  throw new Error('nobody had a spoken turn');
}

test('spoken clues with a called vote that the majority accepts', async ({ page, browser }, testInfo) => {
  const seats = await room(browser, testInfo, page);
  await openSettings(page);
  await pick(page, 'How clues are given', '🎤 Say them out loud');
  await pick(page, 'Minimum turn time', 'Off');
  await pick(page, 'Turn time limit', 'Off');
  await pick(page, 'Early vote', 'Call a vote');
  await pick(page, 'Early vote threshold', 'Majority');
  await closeSettings(page);
  await page.getByRole('button', { name: /Start game/ }).click();
  await readCards(seats);
  await allReady(seats);

  for (let i = 0; i < 3; i++) await sayClue(seats);
  await expect(page.getByText(/Round 2 of 2/)).toBeVisible();

  const [ann, ben, cat] = seats as [Seat, Seat, Seat];
  await ben.page.getByRole('button', { name: 'Call a vote' }).click();
  await expect(ann.page.getByRole('alertdialog', { name: 'Vote call' })).toBeVisible();
  await expect(ann.page.getByText('Ben wants to vote now!')).toBeVisible();
  await ann.page.getByRole('button', { name: 'Agree!' }).click();
  await expect(cat.page.getByRole('heading', { name: 'Discuss!' })).toBeVisible();
});

test('live vote counter moves on once everyone taps', async ({ page, browser }, testInfo) => {
  const seats = await room(browser, testInfo, page);
  await openSettings(page);
  await pick(page, 'Minimum turn time', 'Off');
  await pick(page, 'Turn time limit', 'Off');
  await pick(page, 'Early vote', 'Live counter');
  await pick(page, 'Early vote threshold', 'Everyone');
  await closeSettings(page);
  await page.getByRole('button', { name: /Start game/ }).click();
  await readCards(seats);
  await allReady(seats);

  for (let n = 0; n < 3; n++) {
    for (let i = 0; i < 40; i++) {
      const s = await (async () => {
        for (const seat of seats) if (await seat.page.getByLabel('Your clue').isVisible()) return seat;
        return null;
      })();
      if (s) {
        await s.page.getByLabel('Your clue').fill(`zzword${n}`);
        await s.page.getByRole('button', { name: 'Lock in clue' }).click();
        await expect(s.page.getByLabel('Your clue')).toBeHidden();
        break;
      }
      await page.waitForTimeout(150);
    }
  }
  for (const s of seats.slice(0, 2)) await s.page.getByRole('button', { name: /Vote now\?/ }).click();
  await expect(page.getByRole('button', { name: /ready to vote/ })).toContainText('2/3');
  await expect(page.getByRole('heading', { name: 'Discuss!' })).toBeHidden();
  await (seats[2] as Seat).page.getByRole('button', { name: /Vote now\?/ }).click();
  await expect(page.getByRole('heading', { name: 'Discuss!' })).toBeVisible();
});

test('reactions can be spammed without errors, and skipping discussion goes straight to the vote', async ({ page, browser }, testInfo) => {
  const seats = await room(browser, testInfo, page);
  await openSettings(page);
  await pick(page, 'Minimum turn time', 'Off');
  await pick(page, 'Turn time limit', 'Off');
  await pick(page, 'Discussion', 'Skip');
  await closeSettings(page);
  await page.getByRole('button', { name: /Start game/ }).click();
  await readCards(seats);
  await allReady(seats);

  const [ann, ben] = seats as [Seat, Seat];
  const fire = ann.page.getByRole('button', { name: 'React 🔥' });
  await expect(fire).toBeVisible();
  // All taps in one go inside the page: reactions only float for ~3 s, and one-by-one taps are slow in emulated WebKit.
  await fire.evaluate((el) => {
    for (let i = 0; i < 15; i++) (el as HTMLElement).click();
  });
  const flying = ben.page.locator('div.pointer-events-none[aria-hidden]').locator('span', { hasText: 'Ann' });
  // The old limit let 6 through per 2 s; now every tap arrives.
  await expect.poll(() => flying.count()).toBeGreaterThan(6);

  await playTypedTurns(seats, /Who is the imposter/);
  await expect(ben.page.getByRole('heading', { name: 'Who is the imposter?' })).toBeVisible();
  // Reactions used to wait for a reply that never came and toasted an error 8 s later.
  await ann.page.waitForTimeout(9_000);
  await expect(ann.page.getByText(/did not answer|try again/)).toHaveCount(0);
});

test('undercover mode gives everyone a word card', async ({ page, browser }, testInfo) => {
  const seats = await room(browser, testInfo, page);
  await openSettings(page);
  await pick(page, 'Game mode', '🎭 Undercover');
  await closeSettings(page);
  await page.getByRole('button', { name: /Start game/ }).click();
  const { imposters, cards } = await readCards(seats);
  expect(imposters).toHaveLength(0);
  // Exactly one player holds a different word.
  const counts = new Map<string, number>();
  for (const w of cards.values()) counts.set(w, (counts.get(w) ?? 0) + 1);
  expect([...counts.values()].sort()).toEqual([1, 2]);
});
