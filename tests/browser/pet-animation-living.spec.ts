import {expect, test, type Page} from '@playwright/test';
import {fixtureCatalog, memberFixture} from './memberFixture';

async function openHen(page: Page, visualState = 'normal') {
  const fixture = await memberFixture(page);
  fixture.states.a.activePetType = 'kuning';
  fixture.states.a.cultivations[2].visualState = visualState;
  await page.route('**/api/v1/catalog', route => route.fulfill({json: {success: true, data: fixtureCatalog}}));
  await page.goto('/?screen=beranda');
  const hen = page.locator('.gh-habitat .layered-pet');
  await expect(hen).toHaveAttribute('data-pet-motion', 'playing');
  return {hen, fixture};
}

test('resting is a low grounded loop in the actual compact habitat with decorative petting recovery', async ({page}, testInfo) => {
  await page.setViewportSize({width: 320, height: 568});
  await page.clock.install();
  const {hen, fixture} = await openHen(page, 'resting');
  await expect(hen).toHaveAttribute('data-pet-clip', 'rest');
  await page.clock.runFor(750);
  const body = hen.locator('[data-rig-layer="body"]');
  const transform = await body.getAttribute('transform');
  await page.locator('.gh-habitat').screenshot({path: testInfo.outputPath('mobile-rest.png')});
  await page.clock.runFor(1100);
  expect(await body.getAttribute('transform')).not.toEqual(transform);
  await page.getByRole('button', {name: 'Elus Ayam petelur'}).click();
  await expect(hen).toHaveAttribute('data-pet-clip', 'petting');
  await page.clock.runFor(2350);
  await expect(hen).toHaveAttribute('data-pet-clip', 'rest');
  await expect(hen).toHaveAttribute('data-pet-motion', 'playing');
  expect(fixture.states.a.careRecords).toHaveLength(0);

  await page.getByRole('button', {name: 'Lihat detail Ayam petelur'}).click();
  await expect(hen).toHaveAttribute('data-pet-motion', 'paused');
  const detailHen = page.getByRole('dialog').locator('.layered-pet');
  await expect(detailHen).toHaveAttribute('data-pet-clip', 'rest');
  await expect(detailHen).toHaveAttribute('data-pet-motion', 'playing');
  await page.keyboard.press('Escape');
  await expect(hen).toHaveAttribute('data-pet-motion', 'playing');
});
