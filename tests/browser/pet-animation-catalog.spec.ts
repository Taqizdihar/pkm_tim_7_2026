import {mkdir, writeFile} from 'node:fs/promises';
import {expect, test} from '@playwright/test';
import {SPECIES} from '../../src/data/species.ts';
import {fixturePet, memberFixture} from './memberFixture.ts';

const output = '.artifacts/pet-animation/final-catalog-review';
const categoryLabel = {tunas: 'Tanaman', koki: 'Ikan', kuning: 'Ayam'};
const versions: Record<string, string> = {petelur: '1.2.0', sorgum: '1.1.0', kangkung: '1.1.0'};
const catalog = (['tunas', 'koki', 'kuning'] as const).flatMap(type => SPECIES[type].map(species => {
  const version = versions[species.id] ?? '1.0.0';
  const directory = version === '1.0.0' ? 'v1' : `v${version.slice(0, 3)}`;
  return {...species, type, version, manifest: `/assets/pets/${species.id}/${directory}/manifest.json`};
}));

test('all eleven production packages render in the administrator preview and member habitat', async ({page}) => {
  test.setTimeout(150_000);
  await page.setViewportSize({width: 390, height: 844});
  await page.emulateMedia({reducedMotion: 'reduce'});
  await page.route('**/api/v1/admin/auth/me', route =>
    route.fulfill({json: {data: {name: 'Admin pengujian', csrfToken: 'fixture'}}}));
  const petitions = new Set<string>();
  page.on('request', request => {
    const match = new URL(request.url()).pathname.match(/^\/assets\/pets\/([^/]+)\/[^/]+\/manifest\.json$/);
    if (match) petitions.add(match[1]);
  });
  const {states} = await memberFixture(page);
  const cultivations = catalog.map(({id, type}, index) =>
    fixturePet(String(index + 1), id, {visualState: type === 'tunas' ? 'wilted' : 'sick'}));
  states.a.cultivations = cultivations;
  for (const type of ['tunas', 'koki', 'kuning'] as const) {
    states.a.selectedCultivations[type] = cultivations.find(pet => pet.species.type === type)!.id;
  }
  await mkdir(output, {recursive: true});
  await page.goto('/?screen=beranda', {waitUntil: 'domcontentloaded'});
  const habitat = page.locator('.gh-subject');
  const member = habitat.locator('svg[data-pet-species]');
  await expect(member).toHaveAttribute('data-pet-species', 'sorgum');
  expect([...petitions]).toEqual(['sorgum']);
  const results = [];
  for (const {id, type, image, version, manifest} of catalog) {
    const category = page.getByRole('group', {name: 'Kategori Pet'}).getByRole('button', {name: categoryLabel[type], exact: true});
    await category.click();
    await expect(category).toHaveAttribute('aria-pressed', 'true');
    const selected = cultivations.find(pet => pet.id === states.a.selectedCultivations[type])!;
    await expect(member).toHaveAttribute('data-pet-species', selected.species.slug);
    if (await member.getAttribute('data-pet-species') !== id) {
      await page.getByRole('button', {name: 'Pilih Pet', exact: true}).click();
      const pet = cultivations.find(item => item.species.slug === id)!;
      await page.getByRole('dialog').getByRole('button', {name: new RegExp(pet.nickname, 'i')}).click();
    }
    await expect(member).toHaveAttribute('data-pet-species', id);
    await expect(member).toHaveAttribute('data-pet-version', version);
    await expect(member).toHaveAttribute('data-pet-motion', 'static');
    if (type === 'tunas') await expect(member).toHaveAttribute('data-pet-clip', 'needs-care');
    await habitat.screenshot({path: `${output}/member-${id}.png`});
    results.push({species: id, version, source: image, manifest, memberReducedMotion: await member.getAttribute('data-pet-clip')});
  }

  await page.goto('/admin/pet-animation-preview', {waitUntil: 'domcontentloaded'});
  const selector = page.getByRole('combobox', {name: 'Jenis Pet'});
  const admin = page.locator('.admin-animation-canvas-production svg[data-pet-species]');
  await expect(selector.locator('option')).toHaveCount(11);
  for (const {id, version} of catalog) {
    await selector.selectOption(id);
    await expect(admin).toHaveAttribute('data-pet-species', id);
    await expect(admin).toHaveAttribute('data-pet-version', version);
    await expect(admin).toHaveAttribute('data-pet-motion', 'static');
  }
  await writeFile(`${output}/coverage.json`, JSON.stringify(results, null, 2) + '\n');
});
