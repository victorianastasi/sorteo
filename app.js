import { MIN_PARTICIPANTS, DEFAULT_BUDGET, isValidBudget, parseNames, drawAssignments, createToken, readToken, createPersonalLink, compactDraw } from './lib/draw.js';
import { setupConfetti } from './lib/confetti.js';
import { setupCelebration } from './lib/celebration.js';

const $ = selector => document.querySelector(selector);
const STORAGE_KEY = 'amigo-invisible-navidad-2026-v1';
const DRAFT_KEY = 'amigo-invisible-participantes-2026';
const BUDGET_KEY = 'amigo-invisible-presupuesto-2026';
const PREVIOUS_DRAW_KEY = 'amigo-invisible-sorteo-anterior-2026';
const pesoFormatter = new Intl.NumberFormat('es-AR', { maximumFractionDigits: 0 });
let names = [];
let currentDraw = null;
let toastTimer;
let routeRevision = 0;
let initialLoad = true;
const confetti = setupConfetti($('#confetti'), $('#motion-button'));
const celebration = setupCelebration($('#magic-celebration'));
const calendarFormatter = new Intl.DateTimeFormat('en-US', {
  timeZone: 'America/Argentina/Buenos_Aires', year: 'numeric', month: 'numeric', day: 'numeric',
});

function updateCountdown() {
  const parts = calendarFormatter.formatToParts(new Date());
  const part = type => Number(parts.find(item => item.type === type).value);
  // Compare calendar dates so the count changes at midnight in Argentina, independent of device time zone.
  const today = Date.UTC(part('year'), part('month') - 1, part('day'));
  const days = Math.round((Date.UTC(2026, 11, 24) - today) / 86400000);
  $('#christmas-countdown').textContent = days > 0
    ? `${days === 1 ? 'Falta 1 día' : `Faltan ${days} días`} para el 24/12/2026 🎄`
    : days === 0 ? '¡Hoy es Nochebuena! 🎄' : '¡Felices fiestas! 🎄';
}

updateCountdown();
setInterval(updateCountdown, 60000);
addEventListener('focus', updateCountdown);
document.addEventListener('visibilitychange', () => { if (!document.hidden) updateCountdown(); });

function toast(message, large = false) {
  clearTimeout(toastTimer);
  const notification = $('#toast');
  notification.classList.remove('toast-celebration');
  notification.textContent = message;
  notification.hidden = false;
  if (large) {
    // Restart the entrance and exit smoothly when the celebration is repeated.
    void notification.offsetWidth;
    notification.classList.add('toast-celebration');
  }
  toastTimer = setTimeout(() => { notification.hidden = true; }, large ? 5300 : 4500);
}

function save(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); return true; }
  catch { return false; }
}

function formatBudget(value) {
  return `$${pesoFormatter.format(value)}`;
}

function renderBudget(value) {
  const visible = isValidBudget(value);
  document.querySelectorAll('[data-budget-section]').forEach(element => { element.hidden = !visible; });
  $('.facts-strip').classList.toggle('without-budget', !visible);
  $('.christmas-note').classList.toggle('without-budget', !visible);
  document.querySelectorAll('[data-budget]').forEach(element => {
    element.textContent = visible ? formatBudget(value) : '';
  });
}

function inputBudget() {
  const field = $('#budget');
  return field.value === '' && !field.validity.badInput ? null : field.valueAsNumber;
}

$('#budget').addEventListener('input', () => {
  const budget = inputBudget();
  $('#budget-error').textContent = '';
  $('#budget').removeAttribute('aria-invalid');
  renderBudget(budget);
  if (budget === null || isValidBudget(budget)) save(BUDGET_KEY, budget);
});

function renderNames() {
  const list = $('#participants-list');
  list.replaceChildren();
  names.forEach((name, index) => {
    const chip = document.createElement('div');
    chip.className = 'participant-chip';
    const label = document.createElement('span');
    label.textContent = name;
    const remove = document.createElement('button');
    remove.type = 'button';
    remove.className = 'remove-person';
    remove.textContent = '×';
    remove.setAttribute('aria-label', `Quitar a ${name}`);
    remove.addEventListener('click', () => {
      names.splice(index, 1);
      save(DRAFT_KEY, names);
      renderNames();
      const next = list.querySelectorAll('button')[Math.min(index, names.length - 1)];
      (next || $('#names')).focus();
    });
    chip.append(label, remove);
    list.append(chip);
  });
  $('#participant-count').textContent = `${names.length} ${names.length === 1 ? 'persona' : 'personas'}`;
  $('#empty-state').hidden = names.length > 0;
}

function addNames() {
  try {
    names = parseNames($('#names').value, names);
    $('#names').value = '';
    $('#names').removeAttribute('aria-invalid');
    $('#form-error').textContent = '';
    save(DRAFT_KEY, names);
    renderNames();
    return true;
  } catch (error) {
    $('#form-error').textContent = error.message;
    $('#names').setAttribute('aria-invalid', 'true');
    $('#names').focus();
    return false;
  }
}

$('#participants-form').addEventListener('submit', event => {
  event.preventDefault();
  if (addNames()) $('#names').focus();
});

async function copyLink(link, button, name) {
  try {
    await navigator.clipboard.writeText(link);
    button.textContent = '¡Copiado!';
    toast(`Enlace de ${name} copiado.`);
    setTimeout(() => { button.textContent = 'Copiar enlace'; }, 2500);
  } catch {
    // A selected readonly field keeps copying possible when clipboard permission is denied.
    const field = document.createElement('textarea');
    field.value = link;
    field.readOnly = true;
    field.setAttribute('aria-label', `Enlace personal de ${name}. Seleccionalo para copiarlo.`);
    field.className = 'manual-copy';
    button.closest('.result-row').append(field);
    field.focus();
    field.select();
    field.setSelectionRange(0, link.length);
    toast('Mantené presionado el enlace o usá Ctrl+C para copiarlo.');
    field.addEventListener('blur', () => field.remove(), { once: true });
  }
}

function whatsappIcon() {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  path.setAttribute('fill', 'none');
  path.setAttribute('stroke', 'currentColor');
  path.setAttribute('stroke-width', '1.6');
  path.setAttribute('stroke-linejoin', 'round');
  path.setAttribute('d', 'M20.5 11.5a8.5 8.5 0 0 1-12.7 7.4L3 20l1.2-4.6A8.5 8.5 0 1 1 20.5 11.5Z M8.2 7.2c-.8.7-.6 2.7 1.7 5s4.4 2.6 5.1 1.8l.6-1.1-2.3-1.2-.9 1c-1.3-.6-2.4-1.7-3-3l.9-.8-1.1-2.3Z');
  svg.append(path);
  return svg;
}

function renderResults(focus = false) {
  if (!currentDraw) return;
  save(PREVIOUS_DRAW_KEY, currentDraw);
  const budget = currentDraw.budget === undefined ? DEFAULT_BUDGET : currentDraw.budget;
  $('#budget').value = budget ?? '';
  renderBudget(budget);
  save(BUDGET_KEY, budget);
  $('#setup-panel').hidden = true;
  $('#results-panel').hidden = false;
  const local = ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname) || location.protocol === 'file:';
  $('#local-warning').hidden = !local;
  const list = $('#result-list');
  list.replaceChildren();
  for (const { giver, token } of currentDraw.entries) {
    const link = createPersonalLink(location.href, giver, token);
    const row = document.createElement('li');
    row.className = 'result-row';
    const info = document.createElement('div');
    info.className = 'person-info';
    const avatar = document.createElement('span');
    avatar.className = 'avatar';
    avatar.setAttribute('aria-hidden', 'true');
    avatar.textContent = Array.from(giver)[0].toLocaleUpperCase('es-AR');
    const text = document.createElement('div');
    const name = document.createElement('strong');
    name.className = 'person-name';
    name.textContent = giver;
    const status = document.createElement('span');
    status.className = 'person-status';
    status.textContent = 'Su papelito está listo';
    text.append(name, status);
    info.append(avatar, text);
    const actions = document.createElement('div');
    actions.className = 'share-actions';
    const whatsapp = document.createElement('a');
    whatsapp.className = 'button whatsapp-button';
    whatsapp.target = '_blank';
    whatsapp.rel = 'noopener noreferrer';
    whatsapp.setAttribute('aria-label', `Enviar enlace de ${giver} por WhatsApp`);
    const message = `🎄🎁 ¡Atención, atención! 🎁🎄
¡El sorteo del Amigo Invisible ya está hecho y la suerte decidió!

🥁 ¡Redoble de tambores! Ingresá al siguiente enlace para descubrir a quién te toca regalarle esta Navidad. 👇
🔗 ${link}

${budget === null ? '' : `💰 *Presupuesto:* hasta ${formatBudget(budget)}.\n`}🤫 *Misión:* mantener el secreto.
🎁 *Desafío:* sorprender con un buen regalo.

¡Que empiece la búsqueda del regalo perfecto! Usen su creatividad, activen sus habilidades de detectives y, sobre todo, ¡nada de andar revelando identidades, que el chisme arruina la magia! 😂

🎅 ¡Felices compras y que el espíritu navideño los acompañe! ✨`;
    whatsapp.href = `https://wa.me/?text=${encodeURIComponent(message)}`;
    whatsapp.append(whatsappIcon(), document.createTextNode('WhatsApp'));
    const copy = document.createElement('button');
    copy.type = 'button';
    copy.className = 'button copy-button';
    copy.textContent = 'Copiar enlace';
    copy.setAttribute('aria-label', `Copiar enlace de ${giver}`);
    copy.addEventListener('click', () => copyLink(link, copy, giver));
    actions.append(whatsapp, copy);
    row.append(info, actions);
    list.append(row);
  }
  if (focus) {
    $('#results-panel').scrollIntoView({ behavior: 'smooth', block: 'start' });
    $('#results-title').focus({ preventScroll: true });
  }
}

$('#draw-button').addEventListener('click', async () => {
  if ($('#names').value.trim() && !addNames()) return;
  if (names.length < MIN_PARTICIPANTS) {
    $('#form-error').textContent = `Agregá al menos ${MIN_PARTICIPANTS} personas para hacer el sorteo sin parejas recíprocas.`;
    $('#names').focus();
    return;
  }
  const budget = inputBudget();
  if (budget !== null && !isValidBudget(budget)) {
    $('#budget-error').textContent = 'Ingresá un presupuesto entre $1 y $999.999.999, sin centavos.';
    $('#budget').setAttribute('aria-invalid', 'true');
    $('#budget').focus();
    return;
  }
  const button = $('#draw-button');
  const original = button.innerHTML;
  button.disabled = true;
  button.textContent = 'Mezclando los papelitos…';
  $('#form-error').textContent = '';
  try {
    if (!crypto.subtle) throw new Error('Para realizar el sorteo, abrí la web con HTTPS o desde localhost.');
    const participants = [...names];
    let previousAssignments = [];
    try {
      const previous = JSON.parse(localStorage.getItem(PREVIOUS_DRAW_KEY) || 'null');
      if (previous) previousAssignments = await Promise.all(previous.entries.map(entry => readToken(entry.token)));
    } catch { /* A missing or unreadable history still permits a fresh random draw. */ }
    const assignments = drawAssignments(participants, previousAssignments);
    const entries = await Promise.all(assignments.map(async assignment => ({ giver: assignment.giver, token: await createToken({ ...assignment, budget }) })));
    currentDraw = { version: 1, edition: 2026, budget, entries };
    const saved = save(STORAGE_KEY, currentDraw);
    renderResults(true);
    if (!saved) $('#save-note').textContent = 'Tu navegador no permite guardar el sorteo. Descargá una copia ahora para no perder los enlaces.';
    confetti.burst();
    toast('¡Sorteo listo! Cada persona ya tiene su papelito.');
  } catch (error) {
    $('#form-error').textContent = error.message || 'No pudimos realizar el sorteo. Intentá de nuevo.';
  } finally {
    button.disabled = false;
    button.innerHTML = original;
  }
});

$('#download-button').addEventListener('click', () => {
  if (!currentDraw) return;
  const blob = new Blob([JSON.stringify(currentDraw, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = 'amigo-invisible-navidad-2026-copia-privada.json';
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  toast('Guardá esta copia en privado: contiene todos los enlaces.');
});

$('#reset-button').addEventListener('click', () => $('#reset-dialog').showModal());
$('#reset-dialog').addEventListener('close', () => {
  if ($('#reset-dialog').returnValue !== 'confirm') return;
  names = currentDraw.entries.map(entry => entry.giver);
  currentDraw = null;
  try { localStorage.removeItem(STORAGE_KEY); } catch { /* UI remains usable without storage. */ }
  save(DRAFT_KEY, names);
  renderNames();
  $('#results-panel').hidden = true;
  $('#setup-panel').hidden = false;
  $('#names').focus();
  toast('El grupo está listo para un nuevo sorteo.');
});

$('#import-button').addEventListener('click', () => $('#import-file').click());
$('#import-file').addEventListener('change', async event => {
  const file = event.target.files[0];
  if (!file) return;
  try {
    if (file.size > 400000) throw new Error('Esta copia es demasiado grande. Elegí el archivo JSON que descargaste de este sorteo.');
    const restored = await compactDraw(JSON.parse(await file.text()));
    currentDraw = restored;
    const saved = save(STORAGE_KEY, restored);
    renderResults(true);
    if (!saved) $('#save-note').textContent = 'No se pudo guardar en este navegador. Conservá tu archivo de copia para recuperar el sorteo.';
    toast('Sorteo recuperado. Los resultados siguen siendo los mismos.');
  } catch {
    toast('No pudimos recuperar la copia. Elegí el archivo JSON original del sorteo.');
  } finally { event.target.value = ''; }
});

$('#celebrate-button').addEventListener('click', () => {
  confetti.burst();
  celebration.play();
  toast('¡Feliz\u00a0Navidad! Que el secreto dure hasta el regalo\u00a0♡', true);
});

async function route() {
  const revision = ++routeRevision;
  // Any regalo parameter, including an empty or corrupt one, must stay out of the organizer view.
  const isRecipient = /^#regalo(?:=|$)/.test(location.hash);
  $('#organizer-view').hidden = isRecipient;
  $('#recipient-view').hidden = !isRecipient;
  $('#main-nav').hidden = isRecipient;
  $('#recipient-edition').hidden = !isRecipient;
  if (isRecipient) {
    $('#reveal-loading').hidden = false;
    $('#reveal-content').hidden = true;
    $('#invalid-link').hidden = true;
    try {
      const token = location.hash.slice('#regalo='.length);
      const result = await readToken(token);
      if (revision !== routeRevision) return;
      $('#recipient-greeting').textContent = `¡Hola, ${result.giver}!`;
      $('#recipient-name').textContent = result.recipient;
      const budget = result.budget === undefined ? DEFAULT_BUDGET : result.budget;
      $('#recipient-budget-row').hidden = budget === null;
      $('#recipient-budget').textContent = budget === null ? '' : `hasta ${formatBudget(budget)}`;
      $('#reveal-content').hidden = false;
      confetti.burst();
    } catch {
      if (revision !== routeRevision) return;
      $('#invalid-link').hidden = false;
    } finally {
      if (revision === routeRevision) $('#reveal-loading').hidden = true;
    }
    return;
  }
  if (initialLoad) {
    initialLoad = false;
    try {
      const stored = localStorage.getItem(STORAGE_KEY);
      if (stored) {
        currentDraw = await compactDraw(JSON.parse(stored));
        save(STORAGE_KEY, currentDraw);
        renderResults();
      } else {
        const budget = JSON.parse(localStorage.getItem(BUDGET_KEY) || 'null');
        if (budget === null || isValidBudget(budget)) $('#budget').value = budget ?? '';
        renderBudget(inputBudget());
        const draft = JSON.parse(localStorage.getItem(DRAFT_KEY) || '[]');
        if (Array.isArray(draft) && draft.length) names = parseNames(draft.join('\n'));
        renderNames();
      }
    } catch { toast('No se pudo recuperar el sorteo guardado. Podés importar tu copia o armar uno nuevo.'); }
  }
}

addEventListener('hashchange', route);

const pageSections = document.querySelectorAll('.site-header, #contenido, .site-footer');
pageSections.forEach(section => { section.inert = true; });
const resourcesReady = document.readyState === 'complete'
  ? Promise.resolve()
  : new Promise(resolve => addEventListener('load', resolve, { once: true }));

// Wait for both the assets and the personal result (or saved draw), with no artificial delay.
Promise.all([route(), resourcesReady])
  .catch(() => toast('No pudimos preparar la pantalla. Recargá la página para intentar de nuevo.'))
  .finally(() => {
    const loader = $('#page-loader');
    $('#contenido').setAttribute('aria-busy', 'false');
    pageSections.forEach(section => { section.inert = false; });
    document.body.classList.remove('is-loading');
    loader.classList.add('is-ready');
    setTimeout(() => {
      loader.hidden = true;
      if (!$('#recipient-view').hidden && !$('#reveal-content').hidden) celebration.play();
    }, 250);
  });
