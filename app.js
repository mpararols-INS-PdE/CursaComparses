import { COMPARSES, STORAGE_KEY, Race, formatTime, getScale } from './race.js';

const $ = (id) => document.getElementById(id);
function updateThemeToggle() {
  const light = document.documentElement.dataset.theme === 'light';
  $('theme').setAttribute('aria-checked', String(light));
  $('theme').title = light ? 'Activa el tema fosc' : 'Activa el tema clar';
}
updateThemeToggle();
$('theme').addEventListener('click', () => {
  const theme = document.documentElement.dataset.theme === 'light' ? 'dark' : 'light';
  document.documentElement.dataset.theme = theme;
  updateThemeToggle();
  document.querySelector('meta[name="theme-color"]').content = theme === 'light' ? '#f6f3ec' : '#171c1c';
  try { localStorage.setItem('cursa-comparses-theme', theme); } catch { /* Theme switching works without persistence. */ }
});

let saved = {};
try { saved = JSON.parse(localStorage.getItem(STORAGE_KEY)) || {}; } catch { /* Start clean if storage is unavailable or invalid. */ }
const race = new Race(saved.times || {});
const buttons = new Map();
const lanes = new Map();

for (const group of COMPARSES) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'selector';
  button.style.setProperty('--group-color', group.color);
  button.setAttribute('aria-pressed', 'false');
  button.innerHTML = `<span class="avatar">${group.initials}</span><span class="selector-name">${group.name}</span><span class="selector-indicator" aria-hidden="true">▶</span>`;
  if (group.image) {
    const img = document.createElement('img');
    img.src = group.image;
    img.alt = '';
    button.querySelector('.avatar').replaceChildren(img);
  }
  button.addEventListener('click', () => {
    race.select(group.id);
    updateSelection();
  });
  $('selectors').append(button);
  buttons.set(group.id, button);

  const lane = document.createElement('div');
  lane.className = 'lane';
  lane.style.setProperty('--group-color', group.color);
  lane.innerHTML = `<span class="lane-name">${group.name}</span><div class="track"><div class="trail"></div><div class="racer"><img class="camel" src="./assets/camel.svg" alt=""><span class="racer-saddle"></span></div></div><span class="lane-time">00:00</span>`;
  if (group.image) {
    lane.querySelector('.camel').src = group.image;
    lane.querySelector('.camel').classList.add('custom-image');
  }
  $('lanes').append(lane);
  lanes.set(group.id, lane);
}

function save() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ times: race.snapshot() }));
  } catch {
    $('save-status').textContent = 'Desament no disponible en aquest navegador';
  }
}

function updateSelection() {
  const active = COMPARSES.find(group => group.id === race.activeId);
  for (const group of COMPARSES) {
    const selected = group.id === race.activeId;
    buttons.get(group.id).classList.toggle('is-active', selected);
    buttons.get(group.id).setAttribute('aria-pressed', String(selected));
    buttons.get(group.id).setAttribute('aria-label', `${selected ? 'Pausa' : 'Activa'} ${group.name}`);
    lanes.get(group.id).classList.toggle('is-active', selected);
  }
  $('active-label').textContent = active ? 'ARA TÉ LA PARAULA' : 'LA CURSA ESTÀ EN PAUSA';
  $('active-name').textContent = active ? active.name : 'Selecciona una comparsa per continuar';
  $('live-badge').innerHTML = `<span></span> ${active ? 'EN MARXA' : 'EN PAUSA'}`;
  $('live-badge').classList.toggle('running', Boolean(active));
  $('pause').disabled = !active;
  $('announcement').textContent = active ? `Té la paraula: ${active.name}` : 'Torn en pausa';
  document.querySelector('.active-strip').classList.toggle('is-running', Boolean(active));
  document.querySelector('.active-strip').style.setProperty('--active-color', active?.color || '#e6ad65');
  render();
  save();
}

let lastScale = null;
function render() {
  const times = race.snapshot();
  const scale = getScale(times);
  $('total-time').textContent = formatTime(Object.values(times).reduce((sum, time) => sum + time, 0));
  $('active-time').textContent = formatTime(times[race.activeId] || 0);
  if (scale !== lastScale) {
    $('scale-label').textContent = `Escala · ${scale / 60000} min`;
    $('ruler-marks').innerHTML = [1, 2, 3, 4].map(n => `<span>${formatTime(scale * n / 4)}</span>`).join('');
    lastScale = scale;
  }
  for (const group of COMPARSES) {
    const lane = lanes.get(group.id);
    lane.querySelector('.lane-time').textContent = formatTime(times[group.id]);
    lane.querySelector('.track').style.setProperty('--progress', `${times[group.id] / scale * 100}%`);
  }
}

$('pause').addEventListener('click', () => { race.pause(); updateSelection(); });
$('reset').addEventListener('click', () => $('reset-dialog').showModal());
$('reset-dialog').addEventListener('close', () => {
  if ($('reset-dialog').returnValue === 'reset') { race.reset(); updateSelection(); }
});
$('fullscreen').addEventListener('click', async () => {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await document.documentElement.requestFullscreen();
  } catch { $('announcement').textContent = 'La pantalla completa no està disponible. Pots fer servir el mode de pantalla completa del navegador.'; }
});
document.addEventListener('fullscreenchange', () => {
  $('fullscreen').querySelector('span:last-child').textContent = document.fullscreenElement ? 'Surt de pantalla completa' : 'Pantalla completa';
});
document.addEventListener('keydown', (event) => {
  if (event.code === 'Space' && !event.repeat && !event.target.closest('button, input, select, textarea, dialog, a')) {
    event.preventDefault();
    race.pause();
    updateSelection();
  }
});
document.addEventListener('visibilitychange', save);
window.addEventListener('pagehide', save);
updateSelection();
if (!Object.values(race.times).some(time => time > 0)) {
  $('active-label').textContent = 'TOT A PUNT';
  $('active-name').textContent = 'Qui trencarà el gel?';
}
setInterval(render, 100);
setInterval(save, 1000);
