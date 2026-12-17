export const MIN_PARTICIPANTS = 3;
export const MAX_PARTICIPANTS = 100;
export const MAX_NAME_LENGTH = 60;
export const DEFAULT_BUDGET = 70000;

export function isValidBudget(value) {
  return Number.isSafeInteger(value) && value > 0 && value <= 999999999;
}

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

export function drawAssignments(names, previousAssignments = []) {
  if (names.length < MIN_PARTICIPANTS || names.length > MAX_PARTICIPANTS || !names.every(isValidName) || new Set(names.map(nameKey)).size !== names.length) {
    throw new Error(`El sorteo necesita entre ${MIN_PARTICIPANTS} y ${MAX_PARTICIPANTS} participantes con nombres diferentes.`);
  }
  const previous = new Map(previousAssignments.map(({ giver, recipient }) => [nameKey(giver), nameKey(recipient)]));
  const sameGroup = previous.size === names.length && names.every(name => previous.has(nameKey(name)));
  let recipients;
  // Sample uniformly, excluding self-assignments, reciprocal pairs and an identical previous draw.
  do {
    recipients = names.map((_, i) => i);
    for (let i = recipients.length - 1; i > 0; i--) {
      const j = randomBelow(i + 1);
      [recipients[i], recipients[j]] = [recipients[j], recipients[i]];
    }
  } while (recipients.some((recipient, i) => recipient === i || recipients[recipient] === i) ||
    (sameGroup && recipients.every((recipient, i) => previous.get(nameKey(names[i])) === nameKey(names[recipient]))));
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
  if (!isValidName(assignment.giver) || !isValidName(assignment.recipient) || nameKey(assignment.giver) === nameKey(assignment.recipient)) {
    throw new Error('Resultado inválido.');
  }
  const hasBudget = assignment.budget !== undefined;
  if (hasBudget && assignment.budget !== null && !isValidBudget(assignment.budget)) throw new Error('Presupuesto inválido.');
  const version = hasBudget ? 'v3' : 'v2';
  const key = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, true, ['encrypt', 'decrypt']);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  // Names cannot contain control characters, so NUL separates them without JSON field names.
  const encoder = new TextEncoder();
  const data = encoder.encode(`${assignment.giver}\0${assignment.recipient}${hasBudget ? `\0${assignment.budget ?? ''}` : ''}`);
  const additionalData = encoder.encode(`amigo-invisible:2026:${version}`);
  const encrypted = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData }, key, data));
  const rawKey = new Uint8Array(await crypto.subtle.exportKey('raw', key));
  const packed = new Uint8Array(rawKey.length + iv.length + encrypted.length);
  packed.set(rawKey);
  packed.set(iv, rawKey.length);
  packed.set(encrypted, rawKey.length + iv.length);
  return `${version}.${encode(packed)}`;
}

export async function readToken(token) {
  if (typeof token !== 'string' || token.length > 2000) throw new Error('Enlace inválido.');
  // The optional readable label identifies who receives the link. The encrypted giver is authoritative.
  if (token.includes('~')) {
    const [label, encoded, extra] = token.split('~');
    if (!/^[a-z0-9-]{1,24}$/.test(label) || !encoded || extra !== undefined) throw new Error('Enlace inválido.');
    token = encoded;
  }
  const parts = token.split('.');
  let rawKey, iv, encrypted, additionalData;
  if (parts.length === 2 && ['v2', 'v3'].includes(parts[0])) {
    const packed = decode(parts[1]);
    if (packed.length < 63) throw new Error('Enlace inválido.');
    rawKey = packed.slice(0, 32);
    iv = packed.slice(32, 44);
    encrypted = packed.slice(44);
    additionalData = new TextEncoder().encode(`amigo-invisible:2026:${parts[0]}`);
  } else if (parts.length === 4 && parts[0] === 'v1') {
    // Retain the original JSON format for every link already shared.
    rawKey = decode(parts[1]);
    iv = decode(parts[2]);
    encrypted = decode(parts[3]);
  } else {
    throw new Error('Enlace inválido.');
  }
  if (rawKey.length !== 32 || iv.length !== 12) throw new Error('Enlace inválido.');
  const key = await crypto.subtle.importKey('raw', rawKey, 'AES-GCM', false, ['decrypt']);
  const data = await crypto.subtle.decrypt({ name: 'AES-GCM', iv, ...(additionalData ? { additionalData } : {}) }, key, encrypted);
  const decoded = new TextDecoder('utf-8', { fatal: true }).decode(data);
  let result;
  if (['v2', 'v3'].includes(parts[0])) {
    const names = decoded.split('\0');
    if (names.length !== (parts[0] === 'v3' ? 3 : 2)) throw new Error('Resultado inválido.');
    result = { giver: names[0], recipient: names[1], edition: 2026 };
    if (parts[0] === 'v3') result.budget = names[2] === '' ? null : Number(names[2]);
  } else {
    result = JSON.parse(decoded);
  }
  if (result.edition !== 2026 || !isValidName(result.giver) || !isValidName(result.recipient) || nameKey(result.giver) === nameKey(result.recipient)) {
    throw new Error('Resultado inválido.');
  }
  if (result.budget !== undefined && result.budget !== null && !isValidBudget(result.budget)) throw new Error('Presupuesto inválido.');
  return result;
}

export function createPersonalLink(baseURL, giver, token) {
  const label = giver.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 24).replace(/-+$/g, '') || 'amigo';
  const url = new URL(baseURL);
  url.search = '';
  url.hash = `regalo=${label}~${token}`;
  return url.href;
}

export async function validateBackup(value) {
  // Keep older completed draws recoverable, including those made before the three-person minimum.
  // Restoring a backup must never silently redraw or change previously shared results.
  if (!value || value.version !== 1 || value.edition !== 2026 || !Array.isArray(value.entries) || value.entries.length < 2 || value.entries.length > MAX_PARTICIPANTS) {
    throw new Error('Este archivo no es una copia válida del sorteo de Navidad 2026.');
  }
  const entries = [];
  const recipients = [];
  let budget;
  let hasBudget = value.budget !== undefined;
  if (hasBudget && value.budget !== null && !isValidBudget(value.budget)) throw new Error('Presupuesto inválido.');
  for (const entry of value.entries) {
    if (!entry || !isValidName(entry.giver)) throw new Error('La copia contiene un participante inválido.');
    const result = await readToken(entry.token);
    const entryBudget = result.budget === undefined ? DEFAULT_BUDGET : result.budget;
    if ((budget !== undefined && budget !== entryBudget) || (value.budget !== undefined && value.budget !== entryBudget)) {
      throw new Error('La copia contiene presupuestos diferentes.');
    }
    budget = entryBudget;
    hasBudget ||= result.budget !== undefined;
    if (result.giver !== entry.giver) throw new Error('La copia contiene un enlace que no corresponde a su participante.');
    entries.push({ giver: entry.giver, token: entry.token });
    recipients.push(result.recipient);
  }
  const givers = new Set(entries.map(entry => nameKey(entry.giver)));
  if (givers.size !== entries.length || new Set(recipients.map(nameKey)).size !== entries.length || recipients.some(name => !givers.has(nameKey(name)))) {
    throw new Error('La copia no tiene una asignación única para cada persona.');
  }
  return { version: 1, edition: 2026, ...(hasBudget ? { budget } : {}), entries };
}

export async function compactDraw(value) {
  const draw = await validateBackup(value);
  const entries = await Promise.all(draw.entries.map(async entry => {
    if (/^v[23]\./.test(entry.token)) return entry;
    const assignment = await readToken(entry.token);
    return { giver: entry.giver, token: await createToken(assignment) };
  }));
  return { ...draw, entries };
}
