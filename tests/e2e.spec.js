import { test, expect } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { readToken, createToken, createPersonalLink } from '../lib/draw.js';

test('Papá Noel aparece al terminar la carga, se puede repetir y respeta la pausa y el movimiento reducido', async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const token = await createToken({ giver: 'Sofía', recipient: 'Nico' });
  await page.goto(createPersonalLink('http://localhost:5173/', 'Sofía', token));
  const effect = page.locator('#magic-celebration');
  await expect(page.locator('#page-loader')).toBeHidden();
  await expect(page.locator('#recipient-budget')).toHaveText('hasta $70.000');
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
  await page.getByRole('button', { name: 'Quiero ver a Papá Noel y su renito 😂' }).click();
  await expect(effect).toHaveCount(1);
  await expect(effect).toBeVisible();
  await page.locator('.santa-flight').evaluate(element => element.getAnimations()[0].finish());
  await expect(effect).toBeHidden();
  await page.getByRole('button', { name: 'Quiero ver a Papá Noel y su renito 😂' }).click();
  await expect(effect).toBeVisible();
  await page.getByRole('button', { name: 'Pausar papelitos' }).click();
  await expect(effect).toBeHidden();
  await page.getByRole('button', { name: 'Activar papelitos' }).click();
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.getByRole('button', { name: 'Quiero ver a Papá Noel y su renito 😂' }).click();
  await expect(effect).toBeHidden();
  await expect(page.locator('#toast')).toContainText('¡Feliz Navidad!');
  await page.reload();
  await expect(page.locator('#page-loader')).toBeHidden();
  await expect(page.locator('#recipient-name')).toHaveText('Nico');
  await expect(effect).toBeHidden();
});

test('cuenta regresiva hasta el 24/12/2026 usa la fecha argentina y se actualiza al cambiar el día', async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 320, height: 740 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.clock.install({ time: new Date('2026-12-17T12:00:00-03:00') });
  const token = await createToken({ giver: 'Sofía', recipient: 'Nico', budget: null });
  await page.goto(createPersonalLink('http://localhost:5173/', 'Sofía', token));
  const countdown = page.locator('#christmas-countdown');
  await expect(countdown).toHaveText('Faltan 7 días para el 24/12/2026 🎄');
  expect(await countdown.evaluate(element => element.nextElementSibling.matches('.reveal-copy'))).toBe(true);
  expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false);
  await page.clock.runFor(300);
  await page.screenshot({ path: testInfo.outputPath('cuenta-regresiva-celular.png'), fullPage: true });
  // UTC is already December 24 here, while Argentina is still on December 23.
  await page.clock.setSystemTime(new Date('2026-12-23T23:59:30-03:00'));
  await page.evaluate(() => dispatchEvent(new Event('focus')));
  await expect(countdown).toHaveText('Falta 1 día para el 24/12/2026 🎄');
  await page.clock.fastForward(60000);
  await expect(countdown).toHaveText('¡Hoy es Nochebuena! 🎄');
  await page.clock.setSystemTime(new Date('2026-12-25T12:00:00-03:00'));
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await expect(countdown).toHaveText('¡Felices fiestas! 🎄');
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
  await page.getByLabel('Presupuesto por regalo ($)', { exact: true }).fill('70000');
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
  expect(copied).toMatch(/#regalo=sofia~v3\./);
  expect(await readToken(copied.split('#regalo=')[1])).toEqual(assignments[0]);
  expect(errors).toEqual([]);
});

test('un nuevo sorteo con los mismos nombres renueva las asignaciones incluso después de recargar', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  await page.getByLabel('Nombre de cada participante').fill('Sofía, Nico, Belén');
  await page.getByRole('button', { name: '¡Sortear amigos invisibles!' }).click();
  await expect(page.locator('.result-row')).toHaveCount(3);
  async function results() {
    const hrefs = await page.locator('.whatsapp-button').evaluateAll(links => links.map(link => link.href));
    return Promise.all(hrefs.map(async href => {
      const link = new URL(href).searchParams.get('text').match(/http:\/\/localhost:5173\/#regalo=[A-Za-z0-9_.~-]+/)[0];
      return { link, assignment: await readToken(link.split('#regalo=')[1]) };
    }));
  }
  let previous = await results();
  const original = previous[0];
  await page.getByRole('button', { name: 'Hacer un nuevo sorteo' }).click();
  await page.getByRole('button', { name: 'Conservar sorteo' }).click();
  expect(await results()).toEqual(previous);
  for (let iteration = 0; iteration < 3; iteration++) {
    await page.getByRole('button', { name: 'Hacer un nuevo sorteo' }).click();
    await page.getByRole('button', { name: 'Nuevo sorteo', exact: true }).click();
    await page.reload();
    await expect(page.locator('#participant-count')).toHaveText('3 personas');
    await page.getByRole('button', { name: '¡Sortear amigos invisibles!' }).click();
    await expect(page.locator('.result-row')).toHaveCount(3);
    const next = await results();
    expect(next.map(result => result.assignment.giver)).toEqual(previous.map(result => result.assignment.giver));
    expect(next.map(result => result.assignment.recipient)).not.toEqual(previous.map(result => result.assignment.recipient));
    expect(next.every((result, index) => result.link !== previous[index].link)).toBe(true);
    await page.reload();
    await expect(page.locator('.result-row')).toHaveCount(3);
    expect(await results()).toEqual(next);
    previous = next;
  }
  await page.goto(original.link);
  await expect(page.locator('#recipient-name')).toHaveText(original.assignment.recipient);
});

test('copias y enlaces funcionan en un navegador nuevo, sin datos del organizador', async ({ page, browser }, testInfo) => {
  await page.goto('/');
  await page.getByLabel('Presupuesto por regalo ($)', { exact: true }).fill('45000');
  await expect(page.locator('.budget-ticket strong')).toHaveText('$45.000');
  await page.reload();
  await expect(page.locator('#budget')).toHaveValue('45000');
  await page.getByLabel('Nombre de cada participante').fill('Sofía, Nico, Belén');
  await page.getByRole('button', { name: '¡Sortear amigos invisibles!' }).click();
  await expect(page.locator('.result-row')).toHaveCount(3);
  const firstHref = await page.locator('.whatsapp-button').first().getAttribute('href');
  expect(new URL(firstHref).searchParams.get('text')).toContain('hasta $45.000');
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
  expect(backup.budget).toBe(45000);
  await page.reload();
  await expect(page.locator('.result-row')).toHaveCount(3);
  expect(await page.locator('.whatsapp-button').first().getAttribute('href')).toBe(firstHref);

  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const recipient = await context.newPage();
  await recipient.goto(personal);
  await expect(recipient.locator('#recipient-name')).toHaveText(assignment.recipient);
  await expect(recipient.locator('#recipient-greeting')).toHaveText(`¡Hola, ${assignment.giver}!`);
  await expect(recipient.locator('#recipient-budget')).toHaveText('hasta $45.000');
  await expect(recipient.locator('#organizer-view')).toBeHidden();
  expect(await recipient.evaluate(() => localStorage.length)).toBe(0);
  await recipient.screenshot({ path: testInfo.outputPath('resultado-celular.png'), fullPage: true });
  await recipient.reload();
  await expect(recipient.locator('#recipient-name')).toHaveText(assignment.recipient);
  await expect(recipient.locator('#recipient-budget')).toHaveText('hasta $45.000');
  await recipient.goto('/#regalo=v1.roto');
  await expect(recipient.locator('#invalid-link')).toBeVisible();
  await expect(recipient.locator('#organizer-view')).toBeHidden();
  await expect(recipient.locator('#magic-celebration')).toBeHidden();

  const restored = await context.newPage();
  await restored.goto('/');
  await restored.locator('#import-file').setInputFiles(backupPath);
  await expect(restored.locator('.result-row')).toHaveCount(3);
  await expect(restored.locator('.facts-strip [data-budget]')).toHaveText('$45.000');
  expect(await restored.locator('.whatsapp-button').first().getAttribute('href')).toBe(firstHref);
  await restored.getByRole('button', { name: 'Hacer un nuevo sorteo' }).click();
  await restored.getByRole('button', { name: 'Conservar sorteo' }).click();
  await expect(restored.locator('.result-row')).toHaveCount(3);
  await restored.getByRole('button', { name: 'Hacer un nuevo sorteo' }).click();
  await restored.getByRole('button', { name: 'Nuevo sorteo', exact: true }).click();
  await expect(restored.locator('#setup-panel')).toBeVisible();
  await expect(restored.locator('#participant-count')).toHaveText('3 personas');
  await expect(restored.locator('#budget')).toHaveValue('45000');
  await context.close();
});

test('presupuesto positivo y sin centavos cuando se ingresa en celular', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 740 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  await page.getByLabel('Nombre de cada participante').fill('Sofi, Nico, Belén');
  const budget = page.getByLabel('Presupuesto por regalo ($)', { exact: true });
  for (const invalid of ['0', '-100', '12.5', '1000000000']) {
    await budget.fill(invalid);
    await page.getByRole('button', { name: '¡Sortear amigos invisibles!' }).click();
    await expect(page.locator('#budget-error')).toContainText('Ingresá un presupuesto');
    await expect(budget).toBeFocused();
    await expect(page.locator('#results-panel')).toBeHidden();
  }
  await budget.fill('999999999');
  expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false);
  await page.getByRole('button', { name: '¡Sortear amigos invisibles!' }).click();
  await expect(page.locator('.result-row')).toHaveCount(3);
  const message = new URL(await page.locator('.whatsapp-button').first().getAttribute('href')).searchParams.get('text');
  const link = message.match(/http:\/\/localhost:5173\/#regalo=[A-Za-z0-9_.~-]+/)[0];
  await page.goto(link);
  await expect(page.locator('#recipient-budget')).toHaveText('hasta $999.999.999');
  expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false);
});

test('presupuesto vacío oculta las referencias y se conserva en mensajes, enlaces y copias', async ({ page, browser }, testInfo) => {
  await page.setViewportSize({ width: 320, height: 740 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  const budget = page.getByLabel('Presupuesto por regalo ($)', { exact: true });
  await expect(budget).toHaveValue('');
  await expect(page.locator('[data-budget-section]:visible')).toHaveCount(0);
  await budget.fill('45000');
  await expect(page.locator('.budget-ticket')).toBeVisible();
  await budget.clear();
  await page.reload();
  await expect(budget).toHaveValue('');
  await expect(page.locator('[data-budget-section]:visible')).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false);
  await page.getByLabel('Nombre de cada participante').fill('Sofi, Nico, Belén');
  await page.getByRole('button', { name: '¡Sortear amigos invisibles!' }).click();
  await expect(page.locator('.result-row')).toHaveCount(3);
  const firstHref = await page.locator('.whatsapp-button').first().getAttribute('href');
  const message = new URL(firstHref).searchParams.get('text');
  expect(message).not.toMatch(/presupuesto|\$|70\.000/i);
  expect(message).toContain('🤫 *Misión:* mantener el secreto.');
  const personal = message.match(/http:\/\/localhost:5173\/#regalo=[A-Za-z0-9_.~-]+/)[0];
  expect((await readToken(personal.split('#regalo=')[1])).budget).toBeNull();
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Guardar copia del sorteo' }).click(),
  ]);
  const backupPath = testInfo.outputPath('copia-sin-presupuesto.json');
  await download.saveAs(backupPath);
  expect(JSON.parse(await readFile(backupPath, 'utf8')).budget).toBeNull();
  await page.reload();
  await expect(page.locator('.result-row')).toHaveCount(3);
  await expect(page.locator('[data-budget-section]:visible')).toHaveCount(0);
  expect(await page.locator('.whatsapp-button').first().getAttribute('href')).toBe(firstHref);

  const context = await browser.newContext({ viewport: { width: 320, height: 740 }, reducedMotion: 'reduce' });
  const recipient = await context.newPage();
  await recipient.goto(personal);
  await expect(recipient.locator('#reveal-content')).toBeVisible();
  await expect(recipient.locator('#recipient-budget-row')).toBeHidden();
  expect(await recipient.locator('#reveal-content').innerText()).not.toMatch(/presupuesto|70\.000/i);
  await recipient.reload();
  await expect(recipient.locator('#reveal-content')).toBeVisible();
  await expect(recipient.locator('#recipient-budget-row')).toBeHidden();
  await recipient.screenshot({ path: testInfo.outputPath('resultado-sin-presupuesto.png'), fullPage: true });

  const restored = await context.newPage();
  await restored.goto('/');
  await restored.locator('#import-file').setInputFiles(backupPath);
  await expect(restored.locator('.result-row')).toHaveCount(3);
  await expect(restored.locator('[data-budget-section]:visible')).toHaveCount(0);
  expect(await restored.locator('.whatsapp-button').first().getAttribute('href')).toBe(firstHref);
  await restored.getByRole('button', { name: 'Hacer un nuevo sorteo' }).click();
  await restored.getByRole('button', { name: 'Nuevo sorteo', exact: true }).click();
  await expect(restored.locator('#budget')).toHaveValue('');
  await expect(restored.locator('[data-budget-section]:visible')).toHaveCount(0);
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
