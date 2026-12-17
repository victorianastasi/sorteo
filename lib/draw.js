export const MAX_PARTICIPANTS = 100;
export const MAX_NAME_LENGTH = 60;

export function nameKey(name) {
  return name.normalize('NFKC').toLocaleLowerCase('es-AR');
}

export function isValidName(name) {
  return typeof name === 'string' && name.length > 0 && name.length <= MAX_NAME_LENGTH &&
    name === name.trim() && !/[\p{Cc}\p{Cf}]/u.test(name);
}

export function parseNames(input, existing = []) {
  const additions = input.split(/[,;\r\n]+/u).map(name => name.trim().replace(/\s+/gu, ' ')).filter(Boolean);
  if (!additions.length) throw new Error('Escribí al menos un nombre para agregar.');
  if (existing.length + additions.length > MAX_PARTICIPANTS) throw new Error(`Podés agregar hasta ${MAX_PARTICIPANTS} personas.`);
  const seen = new Set(existing.map(nameKey));
  for (const name of additions) {
    if (!isValidName(name)) throw new Error(`Usá nombres de hasta ${MAX_NAME_LENGTH} caracteres y sin caracteres de control.`);
    if (seen.has(nameKey(name))) throw new Error(`“${name}” ya está en la lista. Si son dos personas distintas, agregá el apellido o una inicial.`);
    seen.add(nameKey(name));
  }
  return [...existing, ...additions];
}

// Rejection sampling keeps integers unbiased, even when the range is not a power of two.
function randomBelow(max) {
  const range = 0x100000000;
  const limit = range - range % max;
  const buffer = new Uint32Array(1);
  do { crypto.getRandomValues(buffer); } while (buffer[0] >= limit);
  return buffer[0] % max;
}

export function drawAssignments(names) {
  if (names.length < 2 || names.length > MAX_PARTICIPANTS || !names.every(isValidName) || new Set(names.map(nameKey)).size !== names.length) {
    throw new Error('El sorteo necesita entre 2 y 100 participantes con nombres diferentes.');
  }
  let recipients;
  // A fresh Fisher–Yates shuffle, rejected if anyone draws themselves, gives a uniform derangement.
  do {
    recipients = names.map((_, i) => i);
    for (let i = recipients.length - 1; i > 0; i--) {
      const j = randomBelow(i + 1);
      [recipients[i], recipients[j]] = [recipients[j], recipients[i]];
    }
  } while (recipients.some((recipient, i) => recipient === i));
  return names.map((giver, i) => ({ giver, recipient: names[recipients[i]] }));
}

function encode(bytes) {
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function decode(text) {
  if (!/^[A-Za-z0-9_-]+$/.test(text)) throw new Error('Formato de enlace inválido.');
  const binary = atob(text.replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(binary, char => char.charCodeAt(0));
}

export async function createToken(assignment) {
  const key = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, true, ['encrypt', 'decrypt']);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const data = new TextEncoder().encode(JSON.stringify({ ...assignment, edition: 2026 }));
  const encrypted = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, data);
  const rawKey = await crypto.subtle.exportKey('raw', key);
  return `v1.${encode(new Uint8Array(rawKey))}.${encode(iv)}.${encode(new Uint8Array(encrypted))}`;
}

export async function readToken(token) {
  if (typeof token !== 'string' || token.length > 2000) throw new Error('Enlace inválido.');
  const parts = token.split('.');
  if (parts.length !== 4 || parts[0] !== 'v1') throw new Error('Enlace inválido.');
  const rawKey = decode(parts[1]);
  const iv = decode(parts[2]);
  if (rawKey.length !== 32 || iv.length !== 12) throw new Error('Enlace inválido.');
  const key = await crypto.subtle.importKey('raw', rawKey, 'AES-GCM', false, ['decrypt']);
  const data = await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, decode(parts[3]));
  const result = JSON.parse(new TextDecoder().decode(data));
  if (result.edition !== 2026 || !isValidName(result.giver) || !isValidName(result.recipient) || nameKey(result.giver) === nameKey(result.recipient)) {
    throw new Error('Resultado inválido.');
  }
  return result;
}

export async function validateBackup(value) {
  if (!value || value.version !== 1 || value.edition !== 2026 || !Array.isArray(value.entries) || value.entries.length < 2 || value.entries.length > MAX_PARTICIPANTS) {
    throw new Error('Este archivo no es una copia válida del sorteo de Navidad 2026.');
  }
  const entries = [];
  const recipients = [];
  for (const entry of value.entries) {
    if (!entry || !isValidName(entry.giver)) throw new Error('La copia contiene un participante inválido.');
    const result = await readToken(entry.token);
    if (result.giver !== entry.giver) throw new Error('La copia contiene un enlace que no corresponde a su participante.');
    entries.push({ giver: entry.giver, token: entry.token });
    recipients.push(result.recipient);
  }
  const givers = new Set(entries.map(entry => nameKey(entry.giver)));
  if (givers.size !== entries.length || new Set(recipients.map(nameKey)).size !== entries.length || recipients.some(name => !givers.has(nameKey(name)))) {
    throw new Error('La copia no tiene una asignación única para cada persona.');
  }
  return { version: 1, edition: 2026, entries };
}
