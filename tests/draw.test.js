import test from 'node:test';
import assert from 'node:assert/strict';
import { parseNames, drawAssignments, createToken, readToken, createPersonalLink, validateBackup, compactDraw } from '../lib/draw.js';

// Captured from the original format before switching to compact links.
const legacyEntries = [
  { giver: 'Sofía', token: 'v1.cZ6HGz1mvV9kJxw3gU7J0k2a4LQt9FUYoacpUHYXqkA.pB2jsbAn0yerHe_g.4BCioGcCWhr4Mmx8I88zZOAFYT0UyUORZJSO-wvryF8Y4Gzo45HkFVNZbrm82MfSAbml75ivOVYpnOcV3ZOXxocvXHA' },
  { giver: 'Nico', token: 'v1.OfST0jR4z3HasTPp6UUrdsfz569yqR9zjJX_J-3_lMo.2uiCcgk-nK3HQJkr.WfsPYMochTLffFfRdmiD6J5QeVRmJqBdiNvnTw8Q6CSglwUz90eCPrRS4fDzLtuCDRsWjMYoZDvkmq3tE6oYQIcZTfE' },
];

test('admite nombres con acentos y varios separadores, sin duplicados', () => {
  assert.deepEqual(parseNames('  Sofía , Nico\nJosé; Belén  '), ['Sofía', 'Nico', 'José', 'Belén']);
  assert.throws(() => parseNames('SOFÍA', ['Sofía']), /ya está/);
  assert.throws(() => parseNames('Sofía, Sofía'), /ya está/);
  assert.throws(() => parseNames('A'.repeat(61)), /hasta 60/);
  assert.throws(() => parseNames('  '), /al menos/);
  assert.throws(() => parseNames('Persona', Array.from({ length: 100 }, (_, i) => `Nombre ${i}`)), /hasta 100/);
});

test('todos regalan y reciben una sola vez, sin autosorteos ni parejas recíprocas', () => {
  for (const count of [3, 4, 5, 6, 7, 20, 100]) {
    const names = Array.from({ length: count }, (_, i) => `Persona ${i}`);
    for (let iteration = 0; iteration < 100; iteration++) {
      const assignments = drawAssignments(names);
      assert.equal(assignments.length, names.length);
      assert.equal(new Set(assignments.map(a => a.recipient)).size, names.length);
      assert.deepEqual(assignments.map(a => a.giver), names);
      const recipientByGiver = new Map(assignments.map(a => [a.giver, a.recipient]));
      for (const assignment of assignments) {
        assert.notEqual(assignment.giver, assignment.recipient);
        assert.ok(names.includes(assignment.recipient));
        assert.notEqual(recipientByGiver.get(assignment.recipient), assignment.giver);
      }
    }
  }
  assert.throws(() => drawAssignments(['Sofi']));
  assert.throws(() => drawAssignments(['Sofi', 'Nico']), /entre 3 y 100/);
  assert.throws(() => drawAssignments(['Sofi', 'sofi']));
  assert.throws(() => drawAssignments(['Sofi', 'Nico', 'sofi']));
});

test('el enlace recupera solo la asignación individual y soporta Unicode', async () => {
  const assignment = { giver: 'José 🎅', recipient: 'Belén & Sofía' };
  const token = await createToken(assignment);
  assert.match(token, /^v2\.[A-Za-z0-9_-]+$/);
  assert.ok(!token.includes('José'));
  assert.deepEqual(await readToken(token), { ...assignment, edition: 2026 });
  assert.notEqual(token, await createToken(assignment));
});

test('rechaza enlaces incompletos o modificados', async () => {
  const token = await createToken({ giver: 'Sofi', recipient: 'Nico' });
  for (const invalid of ['', token.slice(0, -20), 'v9.a.b.c', token.replace('v2.', 'v2.!'), 'v1.a.b.c', 'v2.YQ', `sofia~nico~${token}`, `../~${token}`, null]) {
    await assert.rejects(readToken(invalid));
  }
  const parts = token.split('.');
  parts[1] = (parts[1][0] === 'A' ? 'B' : 'A') + parts[1].slice(1);
  await assert.rejects(readToken(parts.join('.')));
});

test('la copia restaura los mismos resultados y verifica el grupo completo', async () => {
  const assignments = drawAssignments(['Sofi', 'Nico', 'Belén']);
  const entries = await Promise.all(assignments.map(async a => ({ giver: a.giver, token: await createToken(a) })));
  const backup = { version: 1, edition: 2026, entries };
  assert.deepEqual(await validateBackup(JSON.parse(JSON.stringify(backup))), backup);
  await assert.rejects(validateBackup({ ...backup, edition: 2025 }));
  await assert.rejects(validateBackup({ ...backup, entries: entries.slice(1) }));
  await assert.rejects(validateBackup({ ...backup, entries: [entries[0], entries[0]] }));
  await assert.rejects(validateBackup({ ...backup, entries: [{ ...entries[0], giver: 'Otra persona' }, ...entries.slice(1)] }));
});

test('restaurar un sorteo antiguo conserva sus enlaces y resultados originales', async () => {
  const backup = { version: 1, edition: 2026, entries: legacyEntries };
  assert.deepEqual(await validateBackup(backup), backup);
  assert.deepEqual(await readToken(legacyEntries[0].token), { giver: 'Sofía', recipient: 'Nico', edition: 2026 });
});

test('compacta sorteos anteriores y añade el nombre sin cambiar las asignaciones', async () => {
  const backup = { version: 1, edition: 2026, entries: legacyEntries };
  const compact = await compactDraw(backup);
  for (let i = 0; i < legacyEntries.length; i++) {
    assert.match(compact.entries[i].token, /^v2\./);
    const previous = await readToken(legacyEntries[i].token);
    assert.deepEqual(await readToken(compact.entries[i].token), previous);
    const link = createPersonalLink('https://ejemplo.netlify.app/?origen=prueba#sorteo', previous.giver, compact.entries[i].token);
    assert.deepEqual(await readToken(new URL(link).hash.slice('#regalo='.length)), previous);
    const oldLink = `https://ejemplo.netlify.app/#regalo=${legacyEntries[i].token}`;
    assert.ok(link.length < oldLink.length * .8);
    assert.equal(new URL(link).search, '');
  }
  assert.match(createPersonalLink('https://ejemplo.netlify.app/', 'Sofía', compact.entries[0].token), /#regalo=sofia~v2\./);
  assert.deepEqual(await compactDraw(compact), compact);
  assert.equal(legacyEntries[0].token.startsWith('v1.'), true);
});

test('la etiqueta del enlace es legible y el resultado depende de los datos cifrados', async () => {
  const assignment = { giver: 'José / & 🎅', recipient: 'Belén' };
  const token = await createToken(assignment);
  const link = new URL(createPersonalLink('https://ejemplo.netlify.app/fiesta/index.html', assignment.giver, token));
  assert.equal(link.pathname, '/fiesta/index.html');
  assert.match(link.hash, /^#regalo=jose~v2\./);
  assert.deepEqual(await readToken(`otra-persona~${token}`), { ...assignment, edition: 2026 });
  assert.match(createPersonalLink('https://ejemplo.netlify.app/', '🎅', token), /#regalo=amigo~/);
  for (const pair of [
    { giver: 'A'.repeat(60), recipient: '🎁'.repeat(30) },
    { giver: 'A"{}~./', recipient: 'B\\ & ñ' },
  ]) {
    assert.deepEqual(await readToken(await createToken(pair)), { ...pair, edition: 2026 });
  }
  await assert.rejects(createToken({ giver: 'A\0B', recipient: 'C' }));
  await assert.rejects(createToken({ giver: 'Sofi', recipient: 'Sofi' }));
});
