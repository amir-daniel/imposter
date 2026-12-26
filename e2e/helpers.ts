import { type Browser, type BrowserContextOptions, expect, type Page, type TestInfo } from '@playwright/test';

export const AVATARS = ['🦊', '🐼', '🐸', '🐙', '🦄', '🐯', '🐶', '🐱'];

/** Device options of the current project, so every simulated player uses the same device. */
export function deviceOptions(testInfo: TestInfo): BrowserContextOptions {
  const { viewport, userAgent, deviceScaleFactor, isMobile, hasTouch, reducedMotion, baseURL } = testInfo.project.use;
  return { viewport, userAgent, deviceScaleFactor, isMobile, hasTouch, reducedMotion, baseURL };
}

export async function newPage(browser: Browser, testInfo: TestInfo, opts: BrowserContextOptions = {}): Promise<Page> {
  const ctx = await browser.newContext({ ...deviceOptions(testInfo), ...opts });
  return ctx.newPage();
}

export async function fillProfile(page: Page, name: string, emoji: string, submit: RegExp = /Let's go|Join room/) {
  await page.getByPlaceholder('e.g. Maya').fill(name);
  await page.getByRole('button', { name: emoji, exact: true }).click();
  await page.getByRole('button', { name: submit }).click();
}

/** Creates a room from the home screen and returns its code. */
export async function hostRoom(page: Page, name = 'Host'): Promise<string> {
  await page.goto('/');
  await page.getByRole('button', { name: /Create a room/ }).click();
  await fillProfile(page, name, AVATARS[0] as string, /Let's go/);
  await page.waitForURL(/\/r\/[A-Z]{4}$/);
  const code = page.url().split('/').pop() as string;
  await expect(page.getByRole('heading', { name: /Players/ })).toBeVisible();
  return code;
}

export async function joinRoom(page: Page, code: string, name: string, emoji: string) {
  await page.goto(`/r/${code}`);
  await fillProfile(page, name, emoji, /Join room/);
  await expect(page.getByRole('heading', { name: /Players/ })).toBeVisible();
}

export async function openSettings(page: Page) {
  await page.getByRole('button', { name: /Edit/ }).click();
  await expect(page.getByRole('dialog', { name: 'Game settings' })).toBeVisible();
}

export async function pick(page: Page, group: string, option: string) {
  const radio = page.getByRole('radiogroup', { name: group }).getByRole('radio', { name: option, exact: true });
  await radio.scrollIntoViewIfNeeded();
  if ((await radio.getAttribute('aria-checked')) !== 'true') await radio.click();
  await expect(radio).toHaveAttribute('aria-checked', 'true');
}

export async function closeSettings(page: Page) {
  await page.getByRole('button', { name: 'Done' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
}

export interface Seat {
  page: Page;
  name: string;
}

/** Reads every player's secret card during the reveal phase by pressing and holding it, like a player would. */
export async function readCards(seats: Seat[]) {
  const cards = new Map<string, string>();
  for (const s of seats) {
    const card = s.page.getByRole('button', { name: 'Hold to see your card' });
    await card.dispatchEvent('pointerdown');
    const word = s.page.getByTestId('card-word');
    await expect(word).toHaveCount(1);
    cards.set(s.name, ((await word.textContent()) ?? '').trim());
    await card.dispatchEvent('pointerup');
    await expect(word).toHaveCount(0);
  }
  const imposters = seats.filter((s) => cards.get(s.name) === 'Imposter');
  const crew = seats.filter((s) => cards.get(s.name) !== 'Imposter');
  return { cards, imposters, crew, word: crew[0] ? (cards.get(crew[0].name) as string) : null };
}

export async function allReady(seats: Seat[]) {
  for (const s of seats) await s.page.getByRole('button', { name: 'Got it!' }).click();
}

/** Plays typed turns until the first page reaches the given heading. */
export async function playTypedTurns(seats: Seat[], until: RegExp = /Discuss!/) {
  const deadline = Date.now() + 120_000;
  let n = 0;
  while (Date.now() < deadline) {
    if (await seats[0]?.page.getByRole('heading', { name: until }).isVisible()) return;
    let acted = false;
    for (const s of seats) {
      const input = s.page.getByLabel('Your clue');
      if (await input.isVisible()) {
        await input.fill(`zzclue${++n}`);
        await s.page.getByRole('button', { name: 'Lock in clue' }).click();
        await expect(input).toBeHidden();
        acted = true;
        break;
      }
    }
    if (!acted) await seats[0]?.page.waitForTimeout(150);
  }
  throw new Error('turns did not finish');
}

export async function castVotes(seats: Seat[], targetFor: (s: Seat) => string) {
  for (const s of seats) {
    await s.page.getByTestId(`vote-${targetFor(s)}`).click();
    await s.page.getByRole('button', { name: /Lock in my vote/ }).click();
  }
}
