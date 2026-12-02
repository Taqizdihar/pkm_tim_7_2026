import {expect, test, type Page} from '@playwright/test';
import {fixtureCatalog, fixturePet, memberFixture} from './memberFixture';

test.use({reducedMotion: 'no-preference'});

const fishRig = '.layered-pet[data-pet-species="lele"]';

async function fishFixture(page: Page) {
  await page.route('**/api/v1/catalog', route => route.fulfill({json: {success: true, data: fixtureCatalog}}));
  const {states} = await memberFixture(page);
  const member = states.a;
  member.activePetType = 'koki';
  return member;
}

async function openHabitat(page: Page) {
  await page.goto('/?screen=beranda');
  const fish = page.locator('.gh-subject').locator(fishRig);
  await expect(fish).toHaveAttribute('data-pet-version', '1.0.0', {timeout: 12000});
  await expect(fish).toHaveAttribute('data-pet-motion', 'playing');
  return fish;
}

test('Lele cycles through connected swimming, subdued group behaviors and decorative petting', async ({page}) => {
  test.setTimeout(120000);
  await page.setViewportSize({width: 390, height: 844});
  const now = Date.now();
  await page.clock.install({time: now});
  await page.clock.pauseAt(now + 1500);
  const member = await fishFixture(page);
  member.cultivations.push(fixturePet('7', 'lele', {nickname: 'Lele kolam', petMode: 'group', quantity: 100, visualState: 'sick'}));
  const fish = await openHabitat(page);
  await page.clock.runFor(200);
  const rearStrip = fish.locator('[data-rig-layer="body"] [data-rig-strip]').last();
  const initial = await rearStrip.getAttribute('transform');
  const clips = ['swim-up', 'mouth-gulp', 'swim-down', 'turn-around', 'barbel-sense', 'swim-burst', 'fin-flutter', 'explore-bottom', 'surface-gulp'];
  for (const clip of clips) {
    await expect(fish).toHaveAttribute('data-pet-clip', 'idle');
    await page.clock.runFor(5000);
    await expect(fish).toHaveAttribute('data-pet-clip', clip);
    await page.clock.runFor(5000);
  }
  await page.clock.runFor(600);
  expect(await rearStrip.getAttribute('transform')).not.toBe(initial);
  const joins = await fish.locator('[data-rig-layer="body"] [data-rig-strip]').evaluateAll(strips =>
    strips.slice(1).map((strip, index) => {
      const edge = Number(strip.getAttribute('data-strip-start'));
      const from = new DOMPoint(edge, 0).matrixTransform((strips[index] as SVGGElement).transform.baseVal.getItem(0).matrix);
      const to = new DOMPoint(edge, 0).matrixTransform((strip as SVGGElement).transform.baseVal.getItem(0).matrix);
      return Math.abs(from.y - to.y);
    }));
  expect(joins.length).toBeGreaterThan(3);
  expect(Math.max(...joins)).toBeLessThan(.02);
  expect(member.careRecords).toHaveLength(0);

  await page.getByRole('button', {name: 'Pilih Pet', exact: true}).click();
  await page.getByRole('dialog').getByRole('button', {name: /Lele kolam/}).click();
  await expect(fish).toHaveCount(1);
  await expect(fish).toHaveAttribute('data-pet-clip', 'needs-care');
  await expect(fish).toHaveAttribute('data-pet-motion', 'playing');
  await page.clock.runFor(5200);
  await expect(fish).toHaveAttribute('data-pet-clip', 'needs-care-hover');
  await page.clock.runFor(10000);
  await expect(fish).toHaveAttribute('data-pet-clip', 'needs-care-swim');
  await page.getByRole('button', {name: 'Elus Lele kolam'}).click();
  await expect(fish).toHaveAttribute('data-pet-clip', 'petting');
  await page.clock.runFor(2450);
  await expect(fish).toHaveAttribute('data-pet-clip', 'needs-care');
  expect(member.careRecords).toHaveLength(0);
  expect(member.totalPoints).toBe(0);
  await page.getByRole('button', {name: 'Lihat detail Lele kolam', exact: true}).click();
  await expect(page.getByRole('dialog')).toContainText('Kelompok budidaya · 100 ekor');
  await page.keyboard.press('Escape');
  await page.getByRole('button', {name: /Pet Saya/}).click();
  await expect(page.locator(fishRig)).toHaveCount(0);
  await expect(page.getByAltText('Lele', {exact: true})).toHaveCount(2);
});

test('confirmed Lele care uses semantic actions and a failed retry does not animate or duplicate care', async ({page}) => {
  test.setTimeout(60000);
  await page.setViewportSize({width: 390, height: 844});
  const member = await fishFixture(page);
  let shouldFail = true;
  const attempts: string[] = [];
  await page.route('**/api/v1/member/cultivations/2/care-actions', async route => {
    attempts.push(route.request().postDataJSON().client_event_id);
    if (shouldFail) {
      shouldFail = false;
      await route.fulfill({status: 503, json: {error: {message: 'Perawatan belum tercatat.'}}});
    } else await route.fallback();
  });
  const habitat = await openHabitat(page);
  await page.getByRole('button', {name: 'Rawat', exact: true}).click();
  const dialog = page.getByRole('dialog');
  const fish = dialog.locator(fishRig);
  await expect(habitat).toHaveAttribute('data-pet-motion', 'paused');
  await dialog.getByRole('button', {name: /Sudah beri makan/}).click();
  await expect(dialog.getByRole('alert')).toHaveText('Perawatan belum tercatat.');
  await expect(fish).not.toHaveAttribute('data-pet-clip', 'feed');
  expect(member.careRecords).toHaveLength(0);
  for (const [label, clip] of [['beri makan', 'feed'], ['ganti air', 'water-change'], ['bersihkan kolam', 'clean']]) {
    await dialog.getByRole('button', {name: new RegExp(`Sudah ${label}`)}).click();
    await expect(fish).toHaveAttribute('data-pet-clip', clip);
    await expect(dialog.getByText(/berhasil dicatat\./)).toBeVisible();
    await dialog.getByRole('button', {name: 'Catat kegiatan baru'}).click();
  }
  expect(attempts[0]).toBe(attempts[1]);
  expect(member.careRecords).toHaveLength(3);
  expect(member.careRecords.every((entry: {entries: {cultivationId: string}[]}) => entry.entries[0].cultivationId === '2')).toBe(true);
});

test('only the affected Lele is animated for Bulk Care and schedule completion', async ({page}) => {
  const member = await fishFixture(page);
  member.cultivations.push(fixturePet('7', 'lele', {nickname: 'Lele lain'}));
  member.schedules.push({id: '20', cultivationId: '2', nickname: 'Lele', speciesName: 'Lele', quantity: 1,
    petStatus: 'active', ownershipConfirmed: true, actionLabel: 'Ganti air', slot: 'action2', time: '07:00', enabled: true});
  await page.setViewportSize({width: 390, height: 844});
  await openHabitat(page);
  const open = page.getByRole('button', {name: 'Rawat Bersama', exact: true});
  const dialog = page.getByRole('dialog');
  await open.click();
  await dialog.locator('.pet-bulk-choice').filter({hasText: 'Lele lain'}).getByRole('checkbox').check();
  await dialog.getByLabel(/Saya sudah melakukan beri makan/).check();
  await dialog.getByRole('button', {name: 'Catat beri makan bersama'}).click();
  await expect(dialog.getByRole('status')).toContainText('1 Pet, mewakili 1 ekor');
  await expect(dialog.locator(fishRig)).toHaveCount(0);
  await dialog.getByRole('button', {name: 'Selesai', exact: true}).click();
  await open.click();
  await dialog.getByRole('button', {name: 'Pilih semua jenis ini'}).click();
  await dialog.getByLabel(/Saya sudah melakukan beri makan/).check();
  await dialog.getByRole('button', {name: 'Catat beri makan bersama'}).click();
  await expect(dialog.locator(fishRig)).toHaveCount(1);
  await expect(dialog.locator(fishRig)).toHaveAttribute('data-pet-clip', 'feed');
  await dialog.getByRole('button', {name: 'Selesai', exact: true}).click();
  await page.locator('.app-nav').getByRole('button', {name: 'Jadwal', exact: true}).click();
  await expect(page.locator(fishRig)).toHaveCount(0);
  await page.getByRole('button', {name: 'Sudah dirawat'}).click();
  await expect(dialog.locator(fishRig)).toHaveAttribute('data-pet-clip', 'water-change');
  expect(member.careRecords[0].entries[0]).toMatchObject({cultivationId: '2', scheduleId: '20'});
});

test('a missing Lele manifest and a noncanonical carp slug use their catalog still images', async ({page}) => {
  const member = await fishFixture(page);
  member.cultivations.push(fixturePet('7', 'ikan-mas'));
  await page.route('**/assets/pets/lele/v1/manifest.json', route => route.fulfill({status: 404}));
  await page.goto('/?screen=beranda');
  const habitat = page.locator('.gh-habitat');
  await expect(habitat.locator('[data-pet-visual]')).toHaveAttribute('data-pet-visual', 'failed');
  await expect(habitat.getByAltText('Lele')).toHaveAttribute('src', '/assets/generated/lele.webp');
  await page.getByRole('button', {name: 'Pilih Pet', exact: true}).click();
  await page.getByRole('dialog').getByRole('button', {name: /Ikan Mas/}).click();
  await expect(habitat.getByAltText('Ikan Mas')).toHaveAttribute('src', '/assets/generated/ikan-mas.webp');
  await expect(habitat.locator('.layered-pet')).toHaveCount(0);
});

for (const [width, height] of [[320, 568], [341, 760], [360, 800], [390, 844], [430, 932], [768, 1024], [1366, 768], [1440, 900]]) {
  test(`Lele fits the real member habitat at ${width}×${height}`, async ({page}, testInfo) => {
    await page.setViewportSize({width, height});
    await fishFixture(page);
    const fish = await openHabitat(page);
    const [drawing, habitat] = await Promise.all([fish.boundingBox(), page.locator('.gh-habitat').boundingBox()]);
    expect(drawing!.x).toBeGreaterThanOrEqual(habitat!.x);
    expect(drawing!.x + drawing!.width).toBeLessThanOrEqual(habitat!.x + habitat!.width + .2);
    expect(drawing!.y + drawing!.height).toBeLessThanOrEqual(habitat!.y + habitat!.height + .2);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
    if (width === 320 || width === 390) await page.screenshot({path: testInfo.outputPath(`lele-${width}x${height}.png`)});
  });
}
