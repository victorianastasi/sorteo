import { test, expect } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { readToken, createToken, createPersonalLink } from '../lib/draw.js';

test('Papá Noel aparece al terminar la carga, se puede repetir y respeta la pausa y el movimiento reducido', async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const token = await createToken({ giver: 'Sofía', recipient: 'Nico' });
  await page.goto(createPersonalLink('http://localhost:5173/', 'Sofía', token));
  const effect = page.locator('#magic-celebration');
  await expect(page.locator('#page-loader')).toBeHidden();
  await expect(effect).toBeVisible();
  await expect(effect.locator('img')).toHaveJSProperty('complete', true);
  expect(await effect.locator('img').evaluate(image => image.naturalWidth)).toBeGreaterThan(0);
  await page.locator('.santa-flight').evaluate(element => {
    const animation = element.getAnimations()[0];
    animation.pause();
    animation.currentTime = animation.effect.getTiming().duration * .42;
  });
  expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false);
  await page.screenshot({ path: testInfo.outputPath('papa-noel-celular.png') });
  await page.getByRole('button', { name: '¡Que empiece la magia!' }).click();
  await expect(effect).toHaveCount(1);
  await expect(effect).toBeVisible();
  await page.locator('.santa-flight').evaluate(element => element.getAnimations()[0].finish());
  await expect(effect).toBeHidden();
  await page.getByRole('button', { name: '¡Que empiece la magia!' }).click();
  await expect(effect).toBeVisible();
  await page.getByRole('button', { name: 'Pausar papelitos' }).click();
  await expect(effect).toBeHidden();
  await page.getByRole('button', { name: 'Activar papelitos' }).click();
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.getByRole('button', { name: '¡Que empiece la magia!' }).click();
  await expect(effect).toBeHidden();
  await expect(page.locator('#toast')).toContainText('¡Feliz Navidad!');
  await page.reload();
  await expect(page.locator('#page-loader')).toBeHidden();
  await expect(page.locator('#recipient-name')).toHaveText('Nico');
  await expect(effect).toBeHidden();
});

test('loading navideño permanece mientras cargan los recursos y libera la pantalla al terminar', async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 390, height: 844 });
  let releaseImage;
  const imageReady = new Promise(resolve => { releaseImage = resolve; });
  await page.route('**/assets/christmas-gifts.svg', async route => {
    await imageReady;
    await route.continue();
  });
  try {
    await page.goto('/', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('#page-loader')).toBeVisible();
    await expect(page.locator('.loader-title')).toHaveText('Preparando la magia…');
    await expect(page.locator('#contenido')).toHaveAttribute('aria-busy', 'true');
    await expect(page.locator('#contenido')).toHaveAttribute('inert', '');
    await page.screenshot({ path: testInfo.outputPath('loading-navideno.png') });
  } finally { releaseImage(); }
  await expect(page.locator('#page-loader')).toBeHidden();
  await expect(page.locator('#contenido')).toHaveAttribute('aria-busy', 'false');
  await expect(page.locator('#contenido')).not.toHaveAttribute('inert');
  await page.getByRole('link', { name: 'Hagamos el sorteo' }).click();
  await expect(page.getByRole('heading', { name: '¿Quiénes se suman?' })).toBeVisible();
});

test('sorteo completo, enlaces directos y nombres pendientes', async ({ page }, testInfo) => {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('/');
  await expect(page.getByRole('heading', { name: /Un regalo/ })).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath('inicio-escritorio.png'), fullPage: true });
  await page.getByLabel('Nombre de cada participante').fill('Sofía, Nico, Belén, José 🎅');
  await page.getByRole('button', { name: 'Agregar', exact: true }).click();
  await expect(page.locator('#participant-count')).toHaveText('4 personas');
  await page.getByLabel('Nombre de cada participante').fill('SOFÍA');
  await page.getByRole('button', { name: 'Agregar', exact: true }).click();
  await expect(page.locator('#form-error')).toContainText('ya está');
  await page.getByLabel('Nombre de cada participante').fill('Juli');
  // Unsubmitted input is included when drawing.
  await page.getByRole('button', { name: '¡Sortear amigos invisibles!' }).click();
  await expect(page.locator('.result-row')).toHaveCount(5);
  const hrefs = await page.locator('.whatsapp-button').evaluateAll(links => links.map(link => link.href));
  const assignments = [];
  for (const href of hrefs) {
    const message = new URL(href).searchParams.get('text');
    const link = message.match(/http:\/\/localhost:5173\/#regalo=[A-Za-z0-9_.~-]+/)[0];
    const result = await readToken(link.split('#regalo=')[1]);
    expect(message).toContain('🎄🎁 ¡Atención, atención! 🎁🎄');
    expect(message).toContain(`🔗 ${link}`);
    expect(message).toContain('🤫 *Misión:* mantener el secreto.');
    expect(message).toContain('🎅 ¡Felices compras y que el espíritu navideño los acompañe! ✨');
    expect(message).toContain('hasta $70.000');
    assignments.push(result);
  }
  expect(new Set(assignments.map(a => a.recipient)).size).toBe(5);
  expect(assignments.every(a => a.giver !== a.recipient)).toBe(true);
  const recipientByGiver = new Map(assignments.map(a => [a.giver, a.recipient]));
  expect(assignments.every(a => recipientByGiver.get(a.recipient) !== a.giver)).toBe(true);
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.locator('.copy-button').first().click();
  await expect(page.locator('.copy-button').first()).toHaveText('¡Copiado!');
  const copied = await page.evaluate(() => navigator.clipboard.readText());
  expect(copied).toMatch(/#regalo=sofia~v2\./);
  expect(await readToken(copied.split('#regalo=')[1])).toEqual(assignments[0]);
  expect(errors).toEqual([]);
});

test('copias y enlaces funcionan en un navegador nuevo, sin datos del organizador', async ({ page, browser }, testInfo) => {
  await page.goto('/');
  await page.getByLabel('Nombre de cada participante').fill('Sofía, Nico, Belén');
  await page.getByRole('button', { name: '¡Sortear amigos invisibles!' }).click();
  await expect(page.locator('.result-row')).toHaveCount(3);
  const firstHref = await page.locator('.whatsapp-button').first().getAttribute('href');
  const personal = new URL(firstHref).searchParams.get('text').match(/http:\/\/localhost:5173\/#regalo=[A-Za-z0-9_.~-]+/)[0];
  const assignment = await readToken(personal.split('#regalo=')[1]);
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Guardar copia del sorteo' }).click(),
  ]);
  const backupPath = testInfo.outputPath('copia.json');
  await download.saveAs(backupPath);
  const backup = JSON.parse(await readFile(backupPath, 'utf8'));
  expect(backup.entries).toHaveLength(3);
  await page.reload();
  await expect(page.locator('.result-row')).toHaveCount(3);
  expect(await page.locator('.whatsapp-button').first().getAttribute('href')).toBe(firstHref);

  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const recipient = await context.newPage();
  await recipient.goto(personal);
  await expect(recipient.locator('#recipient-name')).toHaveText(assignment.recipient);
  await expect(recipient.locator('#recipient-greeting')).toHaveText(`¡Hola, ${assignment.giver}!`);
  await expect(recipient.locator('#organizer-view')).toBeHidden();
  expect(await recipient.evaluate(() => localStorage.length)).toBe(0);
  await recipient.screenshot({ path: testInfo.outputPath('resultado-celular.png'), fullPage: true });
  await recipient.reload();
  await expect(recipient.locator('#recipient-name')).toHaveText(assignment.recipient);
  await recipient.goto('/#regalo=v1.roto');
  await expect(recipient.locator('#invalid-link')).toBeVisible();
  await expect(recipient.locator('#organizer-view')).toBeHidden();
  await expect(recipient.locator('#magic-celebration')).toBeHidden();

  const restored = await context.newPage();
  await restored.goto('/');
  await restored.locator('#import-file').setInputFiles(backupPath);
  await expect(restored.locator('.result-row')).toHaveCount(3);
  expect(await restored.locator('.whatsapp-button').first().getAttribute('href')).toBe(firstHref);
  await restored.getByRole('button', { name: 'Hacer un nuevo sorteo' }).click();
  await restored.getByRole('button', { name: 'Conservar sorteo' }).click();
  await expect(restored.locator('.result-row')).toHaveCount(3);
  await restored.getByRole('button', { name: 'Hacer un nuevo sorteo' }).click();
  await restored.getByRole('button', { name: 'Nuevo sorteo', exact: true }).click();
  await expect(restored.locator('#setup-panel')).toBeVisible();
  await expect(restored.locator('#participant-count')).toHaveText('3 personas');
  await context.close();
});

test('diseño a 320px, nombres largos y movimiento reducido', async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 320, height: 740 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  await expect(page.getByRole('button', { name: 'Activar papelitos' })).toBeVisible();
  const overflow = () => page.evaluate(() => document.documentElement.scrollWidth > innerWidth);
  expect(await overflow()).toBe(false);
  await page.screenshot({ path: testInfo.outputPath('inicio-320px.png'), fullPage: true });
  await page.getByRole('button', { name: '¡Sortear amigos invisibles!' }).click();
  await expect(page.locator('#form-error')).toContainText('al menos 3');
  await page.getByLabel('Nombre de cada participante').fill(`${'A'.repeat(60)}, Belén`);
  await page.getByRole('button', { name: '¡Sortear amigos invisibles!' }).click();
  await expect(page.locator('#form-error')).toContainText('al menos 3');
  await expect(page.locator('#results-panel')).toBeHidden();
  await page.getByLabel('Nombre de cada participante').fill('Nico');
  await page.getByRole('button', { name: '¡Sortear amigos invisibles!' }).click();
  await expect(page.locator('.result-row')).toHaveCount(3);
  expect(await overflow()).toBe(false);
  await page.screenshot({ path: testInfo.outputPath('enlaces-320px.png'), fullPage: true });
  await page.getByRole('button', { name: 'Activar papelitos' }).click();
  await expect(page.getByRole('button', { name: 'Pausar papelitos' })).toBeVisible();
});
