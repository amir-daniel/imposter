import { expect, test } from '@playwright/test';

test.beforeEach(({}, testInfo) => {
  test.skip(!['iphone', 'pixel', 'ipad'].includes(testInfo.project.name), 'pass-and-play runs on phones and tablets');
});

test('pass and play: one phone, a full game with a secret ballot', async ({ page }) => {
  await page.goto('/local');
  await expect(page.getByRole('heading', { name: 'Pass & play' })).toBeVisible();

  const names = ['Ann', 'Ben', 'Cat'];
  const emojis = ['🦊', '🐼', '🐸'];
  for (let i = 0; i < names.length; i++) {
    await page.getByRole('button', { name: 'Add player' }).click();
    await page.getByLabel('Player name').fill(names[i] as string);
    await page.getByRole('dialog').getByRole('button', { name: emojis[i], exact: true }).click();
    await page.getByRole('button', { name: `Add ${names[i]}` }).click();
  }
  await page.getByRole('button', { name: 'Settings' }).click();
  await page.getByRole('button', { name: 'Fewer rounds' }).click();
  const off = page.getByRole('radiogroup', { name: 'Minimum turn time' }).getByRole('radio', { name: 'Off' });
  await off.scrollIntoViewIfNeeded();
  await off.click();
  await page.getByRole('button', { name: 'Done' }).click();
  await page.getByRole('button', { name: /Start game/ }).click();

  // Each player takes the phone, peeks, and hides their card.
  const cards = new Map<string, string>();
  for (let i = 0; i < 3; i++) {
    const who = (await page.getByRole('button', { name: /^I'm / }).textContent())?.replace("I'm ", '').trim() as string;
    await page.getByRole('button', { name: `I'm ${who}` }).click();
    const card = page.getByRole('button', { name: 'Hold to see your card' });
    await card.dispatchEvent('pointerdown');
    cards.set(who, ((await page.getByTestId('card-word').textContent()) ?? '').trim());
    await card.dispatchEvent('pointerup');
    await page.getByRole('button', { name: 'Got it, hide it' }).click();
  }
  const imposter = [...cards.entries()].find(([, w]) => w === 'Imposter')?.[0] as string;
  const word = [...cards.values()].find((w) => w !== 'Imposter') as string;
  expect(imposter).toBeTruthy();

  for (let i = 0; i < 3; i++) {
    await page.getByRole('button', { name: 'Done ✓' }).click();
    await page.waitForTimeout(150);
  }
  await expect(page.getByRole('heading', { name: 'Discuss!' })).toBeVisible();
  await page.getByRole('button', { name: /Start voting/ }).click();

  for (let i = 0; i < 3; i++) {
    const who = (await page.getByRole('button', { name: /^I'm / }).textContent())?.replace("I'm ", '').trim() as string;
    await page.getByRole('button', { name: `I'm ${who}` }).click();
    const target = who === imposter ? (names.find((n) => n !== who) as string) : imposter;
    await page.getByRole('button', { name: new RegExp(`^${target}`) }).click();
    await page.getByRole('button', { name: /Lock in & hide/ }).click();
  }

  await expect(page.getByText('The imposter!')).toBeVisible({ timeout: 20_000 });
  await page.getByRole('button', { name: `I'm ${imposter}` }).click({ timeout: 20_000 });
  const wrong = (await page.locator('section').getByRole('button').allTextContents()).map((t) => t.trim()).find((t) => t && t !== word) as string;
  await page.getByRole('button', { name: wrong, exact: true }).click();
  await page.getByRole('button', { name: 'Continue ›' }).click();
  await expect(page.getByRole('heading', { name: 'Crew wins!' })).toBeVisible();
  await page.getByRole('button', { name: /See the podium/ }).click();
  await expect(page.getByRole('list', { name: 'Podium' })).toBeVisible();

  // The game survives a refresh.
  await page.reload();
  await expect(page.getByRole('list', { name: 'Podium' }).or(page.getByRole('heading', { name: 'Crew wins!' }))).toBeVisible();
});
