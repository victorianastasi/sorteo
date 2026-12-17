import test from 'node:test';
import assert from 'node:assert/strict';
import { parseNames, drawAssignments, createToken, readToken, validateBackup } from '../lib/draw.js';

test('admite nombres con acentos y varios separadores, sin duplicados', () => {
  assert.deepEqual(parseNames('  Sofía , Nico\nJosé; Belén  '), ['Sofía', 'Nico', 'José', 'Belén']);
  assert.throws(() => parseNames('SOFÍA', ['Sofía']), /ya está/);
  assert.throws(() => parseNames('Sofía, Sofía'), /ya está/);
  assert.throws(() => parseNames('A'.repeat(61)), /hasta 60/);
  assert.throws(() => parseNames('  '), /al menos/);
  assert.throws(() => parseNames('Persona', Array.from({ length: 100 }, (_, i) => `Nombre ${i}`)), /hasta 100/);
});

test('cada persona regala y recibe una sola vez, sin tocarse a sí misma', () => {
  for (const count of [2, 3, 4, 7, 20, 100]) {
    const names = Array.from({ length: count }, (_, i) => `Persona ${i}`);
    for (let iteration = 0; iteration < 100; iteration++) {
      const assignments = drawAssignments(names);
      assert.equal(assignments.length, names.length);
      assert.equal(new Set(assignments.map(a => a.recipient)).size, names.length);
      assert.deepEqual(assignments.map(a => a.giver), names);
      for (const assignment of assignments) {
        assert.notEqual(assignment.giver, assignment.recipient);
        assert.ok(names.includes(assignment.recipient));
      }
    }
  }
  assert.throws(() => drawAssignments(['Sofi']));
  assert.throws(() => drawAssignments(['Sofi', 'sofi']));
});

test('el enlace recupera solo la asignación individual y soporta Unicode', async () => {
  const assignment = { giver: 'José 🎅', recipient: 'Belén & Sofía' };
  const token = await createToken(assignment);
  assert.match(token, /^v1\.[A-Za-z0-9_.-]+$/);
  assert.ok(!token.includes('José'));
  assert.deepEqual(await readToken(token), { ...assignment, edition: 2026 });
  assert.notEqual(token, await createToken(assignment));
});

test('rechaza enlaces incompletos o modificados', async () => {
  const token = await createToken({ giver: 'Sofi', recipient: 'Nico' });
  for (const invalid of ['', token.slice(0, -20), 'v9.a.b.c', token.replace('v1.', 'v1.!'), 'v1.a.b.c', null]) {
    await assert.rejects(readToken(invalid));
  }
  const parts = token.split('.');
  parts[3] = (parts[3][0] === 'A' ? 'B' : 'A') + parts[3].slice(1);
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
