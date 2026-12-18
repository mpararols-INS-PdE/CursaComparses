// Interfície de la cursa: pinta la plaça i la llista, escolta clics i tecles,
// gestiona la pàgina de configuració i ho desa tot. La lògica dels temps és a
// race.js, la configuració a config.js, les figures pujades a images.js i la
// geometria de la volta a plaza.js; aquí només les fem servir.
//
// Ordre del fitxer:
//   1. Referències i estat inicial
//   2. Tema clar i fosc
//   3. Figures, llista i plaça
//   4. Accions (donar la paraula, pausar, desfer, reiniciar)
//   5. Teclat
//   6. Pintat periòdic
//   7. Pàgina de configuració
//   8. Desament, pantalla encesa i funcionament sense connexió

import { SHORTCUTS, STORAGE_KEY, Race, formatTime, lapProgress, photoPath } from './race.js';
import { LIMITS, defaultConfig, loadConfig, saveConfig, normalizeConfig, presentComparses, newComparsa } from './config.js';
import { getImage, putImage, deleteImage, clearImages, prepareImage, blobToDataUrl, dataUrlToBlob } from './images.js';
import { createTrack } from './plaza.js';
import { keepScreenAwake } from './wake-lock.js';

/* 1. Referències i estat inicial ------------------------------------------ */

const $ = (id) => document.getElementById(id);
const ui = {
  now: $('now'),
  nowAvatar: $('now-avatar'),
  nowLabel: $('now-label'),
  nowName: $('now-name'),
  nowTime: $('now-time'),
  totalTime: $('total-time'),
  plaza: $('plaza'),
  plazaMap: $('plaza-map'),
  figures: $('figures'),
  topicTitle: $('topic-title'),
  topicInput: $('topic-input'),
  topicTime: $('topic-time'),
  topic: $('topic'),
  board: $('board'),
  pause: $('pause'),
  pauseLabel: $('pause-label'),
  undo: $('undo'),
  reset: $('reset'),
  resetDialog: $('reset-dialog'),
  theme: $('theme'),
  fullscreen: $('fullscreen'),
  status: $('status'),
  announcement: $('announcement'),
  openSettings: $('open-settings'),
  settings: $('settings'),
  settingsClose: $('settings-close'),
  settingsList: $('settings-list'),
  lapMinutes: $('lap-minutes'),
  turnMinutes: $('turn-minutes'),
  presentCount: $('present-count'),
  addComparsa: $('add-comparsa'),
  exportConfig: $('export-config'),
  importConfig: $('import-config'),
  restoreConfig: $('restore-config'),
  figureFile: $('figure-file'),
  importFile: $('import-file'),
  confirmDialog: $('confirm-dialog'),
  confirmTitle: $('confirm-title'),
  confirmText: $('confirm-text'),
  confirmOk: $('confirm-ok'),
};

// Si el navegador no deixa fer servir el localStorage (passa en algunes
// finestres privades), l'aplicació funciona igual però no recorda res.
const storage = (() => {
  try {
    return window.localStorage;
  } catch {
    return { getItem: () => null, setItem: () => { throw new Error('Sense emmagatzematge'); } };
  }
})();

// La configuració: quines comparses vénen, com són i quant val una volta.
let config = loadConfig(storage);
let byId = new Map();
const lapMs = () => config.lapMinutes * 60 * 1000;

// Recuperem els temps de l'última vegada. La cursa sempre torna en pausa:
// el temps amb la pàgina tancada no compta per a ningú.
const saved = readSaved();
const race = new Race(config.comparses.map(group => group.id), saved.times || {});
if (Object.hasOwn(race.times, saved.lastActiveId)) race.lastActiveId = saved.lastActiveId;

// El tema que es tracta ara i el temps total de paraula que hi havia quan ha
// començat. El temps del tema és la diferència: només compta quan algú parla.
const topic = {
  text: typeof saved.topic === 'string' ? saved.topic : '',
  start: Number.isFinite(saved.topicStart) && saved.topicStart >= 0 ? saved.topicStart : 0,
};

function readSaved() {
  try {
    return JSON.parse(storage.getItem(STORAGE_KEY)) || {};
  } catch {
    return {};
  }
}

/* 2. Tema clar i fosc ----------------------------------------------------- */

// El tema per defecte és el clar, amb els colors de Truc Truc Truc. El fosc
// queda com a alternativa per a sales on el projector enlluerna.
function applyTheme(theme) {
  const light = theme !== 'dark';
  if (light) delete document.documentElement.dataset.theme;
  else document.documentElement.dataset.theme = 'dark';
  ui.theme.setAttribute('aria-checked', String(light));
  ui.theme.title = light ? 'Activa el tema fosc' : 'Activa el tema clar';
  document.querySelector('meta[name="theme-color"]').content = light ? '#73aeab' : '#12302d';
}

applyTheme(document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light');
ui.theme.addEventListener('click', () => {
  const theme = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
  applyTheme(theme);
  try { storage.setItem('cursa-comparses-theme', theme); } catch { /* El tema canvia igualment, però no es recordarà. */ }
});

/* 3. Figures, llista i plaça --------------------------------------------- */

// Figures pujades des de la configuració, ja carregades i a punt per mostrar.
// Per a cada comparsa hi guardem una adreça temporal (object URL) de la imatge.
const customFigures = new Map();

function setCustomFigure(id, blob) {
  if (customFigures.has(id)) URL.revokeObjectURL(customFigures.get(id));
  if (blob) customFigures.set(id, URL.createObjectURL(blob));
  else customFigures.delete(id);
}

// Carrega de la base de dades del navegador les figures pujades. Si alguna ja
// no hi és (per exemple, si s'han esborrat les dades del lloc), la comparsa
// torna a fer servir la figura del projecte o la carpa.
async function loadCustomFigures() {
  for (const group of config.comparses) {
    if (!group.customImage) continue;
    try {
      const blob = await getImage(group.id);
      if (blob) setCustomFigure(group.id, blob);
      else group.customImage = false;
    } catch {
      // Sense accés a IndexedDB no hi ha figures pujades, però tot funciona.
    }
  }
}

// D'on surt la figura: la pujada a la configuració o, si no n'hi ha, la del
// projecte (assets/comparses/<identificador>.png).
function figureSource(group) {
  return customFigures.get(group.id) ?? photoPath(group.id);
}

// Quines imatges existeixen. Ho anem sabent a mesura que carreguen o fallen,
// i així no cal tornar-ho a provar cada cop que es redibuixa la llista.
const loadedSources = new Map();

// Posa dins d'un element la figura de la comparsa. Mentre la imatge carrega,
// i si no existeix, hi ha una carpa de l'Estany pintada del color de la comparsa.
function fillFigure(element, group) {
  element.style.setProperty('--group-color', group.color);
  const src = figureSource(group);
  if (element.dataset.src === src && element.firstElementChild) return;
  element.dataset.src = src;

  if (loadedSources.get(src) === true) {
    element.replaceChildren(figureImage(src));
    return;
  }
  element.replaceChildren(carp());
  if (loadedSources.get(src) === false) return;

  const img = figureImage(src);
  img.addEventListener('load', () => {
    loadedSources.set(src, true);
    // Si mentrestant s'ha canviat la figura, aquesta ja no toca.
    if (element.dataset.src === src) element.replaceChildren(img);
  });
  img.addEventListener('error', () => loadedSources.set(src, false));
}

function figureImage(src) {
  const img = new Image();
  img.alt = '';
  img.decoding = 'async';
  img.src = src;
  return img;
}

// La figura per defecte: una carpa de l'Estany. La foto i el color de la
// comparsa els posen els estils (.carpa).
function carp() {
  const element = document.createElement('span');
  element.className = 'carpa';
  return element;
}

// Cada comparsa que assisteix té una fila a la llista i una figura a la plaça.
// Els elements es guarden per identificador i es reaprofiten quan canvia la
// configuració: així les figures no tornen a sortir des d'una cantonada.
const elements = new Map();
let entries = new Map();
let shortcutToId = new Map();
const rowTemplate = $('row-template');
const figureTemplate = $('figure-template');

function elementsFor(group) {
  if (elements.has(group.id)) return elements.get(group.id);

  const row = rowTemplate.content.firstElementChild.cloneNode(true);
  const button = row.querySelector('.row-button');
  button.addEventListener('click', () => giveTurn(group.id));
  const figure = figureTemplate.content.firstElementChild.cloneNode(true);
  // La primera vegada la figura apareix directament al seu lloc, sense lliscar.
  figure.classList.add('is-new');

  const created = {
    row,
    button,
    figure,
    time: row.querySelector('.row-time'),
    laps: row.querySelector('.row-laps'),
    texts: { time: '', laps: '' },
  };
  elements.set(group.id, created);
  return created;
}

// Construeix la llista i les figures a partir de la configuració. Es crida en
// arrencar i cada vegada que es canvia alguna cosa a la configuració.
function buildStage() {
  byId = new Map(config.comparses.map(group => [group.id, group]));
  const present = presentComparses(config);
  entries = new Map();
  shortcutToId = new Map();

  present.forEach((group, index) => {
    const parts = elementsFor(group);
    // Si n'hi ha més que tecles, les últimes només es poden clicar.
    const shortcut = SHORTCUTS[index];
    const key = shortcut ? shortcut.label : '·';
    if (shortcut) shortcutToId.set(shortcut.code, group.id);

    parts.row.style.setProperty('--group-color', group.color);
    parts.row.querySelector('.row-key').textContent = key;
    parts.row.querySelector('.row-name').textContent = group.name;
    parts.button.title = shortcut ? `${group.name} (tecla ${key})` : group.name;
    fillFigure(parts.row.querySelector('.thumb'), group);

    parts.figure.style.setProperty('--group-color', group.color);
    parts.figure.style.setProperty('--figure-scale', String(group.size));
    fillFigure(parts.figure.querySelector('.figure-body'), group);

    entries.set(group.id, { ...parts, index, group });
  });

  // Les que han deixat d'existir ja no cal guardar-les.
  for (const id of elements.keys()) {
    if (!byId.has(id)) elements.delete(id);
  }

  ui.board.replaceChildren(...[...entries.values()].map(entry => entry.row));
  ui.figures.replaceChildren(...[...entries.values()].map(entry => entry.figure));
  if (!entries.size) ui.board.append(emptyBoard());

  drawPlaza();
  updateTurn();
}

function emptyBoard() {
  const item = document.createElement('li');
  item.className = 'board-empty';
  item.textContent = 'No hi ha cap comparsa marcada com a present. Obre la configuració per triar qui ve a la reunió.';
  return item;
}

// La plaça es dibuixa a la mida real que té a la pantalla i es torna a
// dibuixar quan canvia la mida de la finestra. És un plànol vist des de dalt,
// de fora cap endins: les cases amb els porxos, el carrer empedrat per on
// passa el ball i, al mig, la sorra amb els arbres.
//
// `layout` guarda el que fa falta per col·locar les figures.
let layout = null;

function drawPlaza() {
  const width = ui.plaza.clientWidth;
  const height = ui.plaza.clientHeight;
  if (!width || !height) return;

  // Totes les mides surten del costat curt de la plaça, que és el que limita.
  const short = Math.min(width, height);
  const porch = Math.round(short * 0.07);
  const road = Math.round(short * 0.19);
  const figureSize = Math.round(road * 0.8);

  // El ball passa pel mig del carrer. El radi de gir és el just perquè les
  // figures no tallin la cantonada de la sorra; la plaça en si és un rectangle.
  const track = createTrack(width, height, porch + road / 2, road / 2);
  layout = { track, road, figureSize };
  ui.plaza.style.setProperty('--figure-size', `${figureSize}px`);

  const sand = {
    x: porch + road,
    y: porch + road,
    width: width - 2 * (porch + road),
    height: height - 2 * (porch + road),
  };

  // El tema s'escriu dins la sorra, deixant lloc per als arbres i les marques
  // de temps de les vores.
  const margin = short * 0.1;
  Object.assign(ui.topic.style, {
    left: `${sand.x + margin}px`,
    right: `${sand.x + margin}px`,
    top: `${sand.y + margin * 0.6}px`,
    bottom: `${sand.y + margin * 0.6}px`,
  });

  ui.plazaMap.setAttribute('viewBox', `0 0 ${width} ${height}`);
  ui.plazaMap.innerHTML = [
    drawPorches(width, height, porch),
    `<rect class="plaza-road" x="${porch}" y="${porch}" width="${width - 2 * porch}" height="${height - 2 * porch}"/>`,
    `<rect class="plaza-sand" x="${sand.x}" y="${sand.y}" width="${sand.width}" height="${sand.height}" rx="6"/>`,
    drawTrees(sand, short),
    drawStartLine(track.pointAt(0), road),
    drawQuarterMarks(track, road, lapMs()),
  ].join('');

  render();
}

// Les cases que envolten la plaça i, a sota, els porxos: un passadís més
// fosc amb una filera de pilars a tocar del carrer.
function drawPorches(width, height, porch) {
  const arcade = porch * 0.45;
  const pillar = Math.max(3, porch * 0.16);
  const gap = porch * 1.4;
  const pillars = [];

  // Pilars al llarg dels quatre costats, a la vora interior dels porxos.
  const inner = porch - pillar;
  for (let x = porch; x <= width - porch; x += gap) {
    pillars.push([x, inner], [x, height - porch]);
  }
  for (let y = porch + gap; y < height - porch; y += gap) {
    pillars.push([inner, y], [width - porch, y]);
  }

  return `
    <rect class="plaza-building" width="${width}" height="${height}"/>
    <rect class="plaza-arcade" x="${porch - arcade}" y="${porch - arcade}" width="${width - 2 * (porch - arcade)}" height="${height - 2 * (porch - arcade)}"/>
    <g class="plaza-pillar">${pillars.map(([x, y]) => `<rect x="${x - pillar / 2}" y="${y}" width="${pillar}" height="${pillar}"/>`).join('')}</g>`;
}

// Arbres en filera a tocar de les vores de la sorra, com els plàtans de la
// plaça. El mig queda lliure per al títol.
function drawTrees(sand, short) {
  const radius = short * 0.03;
  const margin = radius * 1.7;
  const spacing = radius * 3.6;
  const trees = [];

  const columns = Math.max(1, Math.floor((sand.width - 2 * margin) / spacing));
  const rows = Math.max(1, Math.floor((sand.height - 2 * margin) / spacing));
  const stepX = (sand.width - 2 * margin) / columns;
  const stepY = (sand.height - 2 * margin) / rows;

  for (let i = 0; i <= columns; i++) {
    const x = sand.x + margin + i * stepX;
    trees.push([x, sand.y + margin], [x, sand.y + sand.height - margin]);
  }
  for (let j = 1; j < rows; j++) {
    const y = sand.y + margin + j * stepY;
    trees.push([sand.x + margin, y], [sand.x + sand.width - margin, y]);
  }

  // Cada copa és una mica diferent perquè no semblin segells. La variació surt
  // de la posició de l'arbre, de manera que no canvia d'un dibuix a l'altre.
  return `<g class="plaza-trees">${trees.map(([x, y], i) => {
    const size = radius * (0.85 + ((i * 37) % 10) / 30);
    return `<circle class="plaza-tree" cx="${x}" cy="${y}" r="${size}"/>`
      + `<circle class="plaza-tree" cx="${x + size * 0.35}" cy="${y - size * 0.3}" r="${size * 0.7}"/>`
      + `<circle class="plaza-trunk" cx="${x}" cy="${y}" r="${radius * 0.16}"/>`;
  }).join('')}</g>`;
}

// Línia de sortida: una franja de quadres que travessa el carrer. El rètol va
// a la dreta de la línia, perquè a l'esquerra hi ha les comparses que esperen.
function drawStartLine(start, road) {
  const square = road / 6;
  const checks = [];
  for (let row = 0; row < 6; row++) {
    for (let column = 0; column < 2; column++) {
      if ((row + column) % 2) continue;
      checks.push(`<rect x="${start.x - square + column * square}" y="${start.y - road / 2 + row * square}" width="${square}" height="${square}"/>`);
    }
  }
  return `<g class="plaza-start">${checks.join('')}</g>
    <text class="plaza-start-label" x="${start.x + square * 1.5}" y="${start.y - road / 2 - 10}">SORTIDA</text>`;
}

// Marques cada quart de volta, amb el temps que representen, a la vora de la sorra.
function drawQuarterMarks(track, road, lap) {
  return [0.25, 0.5, 0.75].map(fraction => {
    const point = track.pointAt(track.length * fraction);
    const x = point.x - point.normal[0] * (road / 2 + 12);
    const y = point.y - point.normal[1] * (road / 2 + 12);
    const anchor = point.normal[0] > 0.5 ? 'end' : point.normal[0] < -0.5 ? 'start' : 'middle';
    return `<text class="plaza-mark" x="${x}" y="${y}" text-anchor="${anchor}" dominant-baseline="middle">${formatTime(lap * fraction)}</text>`;
  }).join('');
}

new ResizeObserver(drawPlaza).observe(ui.plaza);

/* 4. Accions -------------------------------------------------------------- */

// Totes les accions passen per aquí perquè la pantalla, el desament i l'avís
// per a lectors de pantalla quedin sempre sincronitzats.
function afterChange(message) {
  updateTurn();
  render();
  save();
  if (message) announce(message);
}

function giveTurn(id) {
  race.select(id);
  const group = byId.get(id);
  afterChange(race.activeId ? `Té la paraula: ${group.name}` : `Pausa: ${group.name}`);
}

function togglePause() {
  if (!race.activeId && !race.lastActiveId) return;
  race.toggle();
  const group = byId.get(race.lastActiveId);
  afterChange(race.activeId ? `Reprèn: ${group.name}` : 'Torn en pausa');
}

function undo() {
  const action = race.undo();
  if (!action) return;
  const descriptions = {
    select: 'el canvi de torn',
    pause: 'la pausa',
    reset: 'el reinici',
  };
  afterChange(`S'ha desfet ${descriptions[action]}`);
}

ui.pause.addEventListener('click', togglePause);
ui.undo.addEventListener('click', undo);

ui.reset.addEventListener('click', () => {
  // Buidem el valor anterior: si no, tancar amb Esc repetiria l'últim resultat.
  ui.resetDialog.returnValue = '';
  ui.resetDialog.showModal();
});
ui.resetDialog.addEventListener('close', () => {
  if (ui.resetDialog.returnValue !== 'reset') return;
  race.reset();
  topic.start = 0;
  afterChange('Cursa reiniciada. Ho pots desfer amb Desfés.');
});

async function toggleFullscreen() {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await document.documentElement.requestFullscreen();
  } catch {
    announce('La pantalla completa no està disponible. Fes servir la del navegador.');
  }
}
ui.fullscreen.addEventListener('click', toggleFullscreen);
document.addEventListener('fullscreenchange', () => {
  const label = document.fullscreenElement ? 'Surt de pantalla completa' : 'Pantalla completa';
  ui.fullscreen.setAttribute('aria-label', label);
  ui.fullscreen.title = `${label} (F)`;
});

// Actualitza tot el que depèn de qui té la paraula. Només cal quan canvia.
function updateTurn() {
  const active = byId.get(race.activeId);
  const last = byId.get(race.lastActiveId);
  const pristine = !active && !race.canUndo && Object.values(race.times).every(time => time === 0);

  for (const [id, { row, button, figure }] of entries) {
    const selected = id === race.activeId;
    row.classList.toggle('is-active', selected);
    figure.classList.toggle('is-active', selected);
    button.setAttribute('aria-pressed', String(selected));
  }

  const shown = active || last;
  ui.now.classList.toggle('is-running', Boolean(active));
  if (shown) {
    ui.now.style.setProperty('--group-color', shown.color);
    if (ui.nowAvatar.dataset.id !== shown.id) {
      ui.nowAvatar.dataset.id = shown.id;
      fillFigure(ui.nowAvatar, shown);
    }
  } else {
    ui.nowAvatar.replaceChildren();
    delete ui.nowAvatar.dataset.id;
  }

  // Quan algú parla, l'etiqueta de sobre el nom l'actualitza render(), perquè
  // pot incloure el temps del torn.
  if (active) {
    ui.nowName.textContent = active.name;
  } else if (pristine || !last) {
    ui.nowLabel.textContent = 'TOT A PUNT';
    ui.nowName.textContent = 'Qui trencarà el gel?';
  } else {
    ui.nowLabel.textContent = 'EN PAUSA';
    ui.nowName.textContent = `Espai per tornar a ${last.name}`;
  }

  ui.pauseLabel.textContent = active ? 'Pausa' : 'Reprèn';
  ui.pause.disabled = !active && !last;
  ui.undo.disabled = !race.canUndo;
}

// El tema que es tracta ara, al mig de la plaça. Es clica, s'escriu i es
// confirma amb Retorn (o clicant fora). Esc el deixa com estava. Si el text
// canvia, el comptador del tema torna a zero; si es deixa buit, no hi ha tema.
function showTopic() {
  ui.topicTitle.textContent = topic.text || 'Ball de passada';
  ui.topicTitle.classList.toggle('is-empty', !topic.text);
}

function editTopic() {
  ui.topicInput.value = topic.text;
  ui.topicTitle.hidden = true;
  ui.topicInput.hidden = false;
  ui.topicInput.focus();
  ui.topicInput.select();
}

function finishTopic(accept) {
  if (ui.topicInput.hidden) return;
  ui.topicInput.hidden = true;
  ui.topicTitle.hidden = false;
  const text = ui.topicInput.value.trim().replace(/\s+/g, ' ');
  if (accept && text !== topic.text) {
    topic.text = text;
    topic.start = Object.values(race.snapshot()).reduce((sum, time) => sum + time, 0);
    showTopic();
    afterChange(text ? `Tema: ${text}` : 'Sense tema');
  }
}

ui.topicTitle.addEventListener('click', editTopic);
ui.topicInput.addEventListener('keydown', (event) => {
  if (event.key === 'Enter') {
    // Sense això, el Retorn també «clicaria» el títol, que rep el focus, i
    // tornaria a obrir el camp.
    event.preventDefault();
    finishTopic(true);
  }
  else if (event.key === 'Escape') finishTopic(false);
});
ui.topicInput.addEventListener('blur', () => finishTopic(true));
showTopic();

/* 5. Teclat --------------------------------------------------------------- */

// Les dreceres funcionen tingui el focus on el tingui. Per això escoltem al
// document i evitem que l'espai activi l'últim botó clicat.
document.addEventListener('keydown', (event) => {
  // Amb qualsevol diàleg obert (reinici, configuració...), les tecles són seves.
  if (anyDialogOpen()) return;
  // Mentre s'escriu el tema, les tecles són lletres, no dreceres.
  if (event.target.closest?.('input, textarea')) return;
  // Amb Ctrl, Cmd o Alt deixem fer al navegador (per exemple, Cmd+R per recarregar),
  // excepte Ctrl/Cmd+Z, que també desfà.
  const command = event.ctrlKey || event.metaKey;
  if (command && event.code === 'KeyZ') {
    event.preventDefault();
    undo();
    return;
  }
  if (command || event.altKey) return;

  if (event.code === 'Space') {
    event.preventDefault();
    if (!event.repeat) togglePause();
  } else if (event.code === 'Backspace') {
    event.preventDefault();
    undo();
  } else if (event.code === 'KeyF') {
    toggleFullscreen();
  } else if (shortcutToId.has(event.code) && !event.repeat) {
    giveTurn(shortcutToId.get(event.code));
  }
});

// Alguns navegadors activen els botons quan es deixa anar l'espai, no quan es
// prem. També ho bloquegem per no fer dues accions alhora.
document.addEventListener('keyup', (event) => {
  if (event.code === 'Space' && !anyDialogOpen() && !event.target.closest?.('input, textarea')) event.preventDefault();
});

function anyDialogOpen() {
  return Boolean(document.querySelector('dialog[open]'));
}

/* 6. Pintat periòdic ------------------------------------------------------ */

function render() {
  const times = race.snapshot();
  const total = Object.values(times).reduce((sum, time) => sum + time, 0);

  setText(ui.totalTime, formatTime(total));
  setText(ui.topicTime, topic.text ? `Temps del tema ${formatTime(total - topic.start)}` : '');
  setText(ui.nowTime, formatTime(times[race.activeId ?? race.lastActiveId] || 0));
  renderTurnLabel();

  // Les comparses que encara no han parlat esperen apilonades just abans de la
  // línia de sortida, com quan comença el ball de passada: files que ocupen
  // l'amplada del carrer, una darrere l'altra, en l'ordre de la llista.
  let waiting = 0;
  const count = entries.size;
  // Si n'esperen poques, la fila es centra al carrer en lloc d'arrambar-se a un costat.
  const across = Math.min(PILE_WIDTH, [...entries.keys()].filter(id => !(times[id] > 0)).length);

  for (const [id, entry] of entries) {
    const time = times[id] || 0;
    const { laps, fraction } = lapProgress(time, lapMs());
    setCachedText(entry, 'time', formatTime(time));
    setCachedText(entry, 'laps', laps === 0 ? '' : laps === 1 ? '1 volta' : `${laps} voltes`);
    entry.row.style.setProperty('--fraction', String(fraction));

    if (!layout) continue;
    const { track, road, figureSize } = layout;
    if (time > 0) {
      // Cada comparsa té el seu lloc fix dins l'amplada del carrer, de més
      // endins a més enfora, perquè quan dues van juntes no quedin exactament
      // una sobre l'altra.
      const lane = count > 1 ? entry.index / (count - 1) - 0.5 : 0;
      placeFigure(entry, track.pointAt(fraction * track.length), lane * road * 0.5, id === race.activeId);
    } else {
      const place = waiting++;
      const row = place % PILE_WIDTH;
      const column = Math.floor(place / PILE_WIDTH);
      const distance = -(figureSize * 0.35 + column * figureSize * 0.5);
      const offset = across > 1 ? (row / (across - 1) - 0.5) * road * 0.6 : 0;
      placeFigure(entry, track.pointAt(distance), offset, false);
    }
  }
}

// Quantes figures caben una al costat de l'altra a la sortida.
const PILE_WIDTH = 5;

// L'etiqueta de sobre el nom de qui parla. Si hi ha avís de torn llarg, hi
// surt quant fa que parla i, quan s'ha passat, la capçalera es posa en vermell.
function renderTurnLabel() {
  const limit = config.turnMinutes * 60 * 1000;
  const over = Boolean(race.activeId) && limit > 0 && race.turnTime >= limit;
  ui.now.classList.toggle('is-over', over);
  if (!race.activeId) return;

  let label = 'ARA TÉ LA PARAULA';
  if (over) label = `TORN LLARG · ${formatTime(race.turnTime)} (AVÍS ALS ${formatTime(limit)})`;
  else if (limit > 0) label = `ARA TÉ LA PARAULA · TORN ${formatTime(race.turnTime)}`;
  setText(ui.nowLabel, label);
}

// Col·loca una figura sobre el carrer, desplaçada `offset` píxels cap a fora
// (o cap a dins, si és negatiu) des del mig del carrer.
function placeFigure(entry, point, offset, active) {
  const x = point.x + point.normal[0] * offset;
  const y = point.y + point.normal[1] * offset;
  entry.figure.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
  // Una figura nova es col·loca sense transició. Forcem el navegador a aplicar
  // la posició abans de treure la marca; a partir d'aquí ja llisca.
  if (entry.figure.classList.contains('is-new')) {
    void entry.figure.offsetWidth;
    entry.figure.classList.remove('is-new');
  }
  entry.figure.classList.toggle('is-flipped', facesLeft(point.heading) !== entry.group.facesLeft);
  // Les de més avall de la pantalla queden davant, com si fos en perspectiva.
  // La que té la paraula sempre és al davant de tot.
  entry.figure.style.zIndex = active ? 10000 : String(Math.round(y));
}

// Si la figura ha de mirar cap a l'esquerra per anar cap on camina. Als trams
// verticals decideix el sentit: pujant pel costat dret ve de baix, on anava cap
// a la dreta; baixant per l'esquerre ve de dalt, on anava cap a l'esquerra.
function facesLeft([dx, dy]) {
  if (Math.abs(dx) > 0.05) return dx < 0;
  return dy > 0;
}

function setText(element, text) {
  if (element.textContent !== text) element.textContent = text;
}

function setCachedText(entry, key, text) {
  if (entry.texts[key] === text) return;
  entry.texts[key] = text;
  entry[key].textContent = text;
}

// El temps real es calcula a race.js; això només refresca la pantalla.
setInterval(render, 200);

/* 7. Pàgina de configuració ---------------------------------------------- */

// La configuració s'obre amb l'engranatge de la capçalera. Tots els canvis
// s'apliquen a l'instant a la plaça i a la llista, que queden darrere, i es
// desen sols. La cursa no s'atura: si algú parlava, continua parlant.

ui.openSettings.addEventListener('click', () => {
  renderSettings();
  ui.settings.showModal();
});
ui.settingsClose.addEventListener('click', () => ui.settings.close());

// Desa la configuració i ho torna a pintar tot. `structure` vol dir que ha
// canviat la llista en si (ordre, comparses noves o esborrades, figures) i cal
// refer també la pàgina de configuració; si no, només se n'actualitzen les
// tecles i el recompte, perquè no es perdi el focus del camp que s'edita.
function commitConfig({ structure = false } = {}) {
  try {
    saveConfig(storage, config);
  } catch {
    announce('No s\'ha pogut desar la configuració en aquest navegador');
  }
  syncRaceWithConfig();
  buildStage();
  save();
  if (structure) renderSettings();
  else refreshSettingsKeys();
}

// La cursa ha de saber quines comparses existeixen. Si la que tenia la paraula
// deixa de venir, el torn queda en pausa; i si l'última que ha parlat ja no hi
// és, l'espai no la pot reprendre.
function syncRaceWithConfig() {
  race.setIds(config.comparses.map(group => group.id));
  const present = new Set(presentComparses(config).map(group => group.id));
  if (race.activeId && !present.has(race.activeId)) race.pause();
  if (race.lastActiveId && !present.has(race.lastActiveId)) race.lastActiveId = null;
}

const settingTemplate = $('setting-template');

// Pinta de nou la llista de comparses de la configuració.
function renderSettings() {
  ui.lapMinutes.min = LIMITS.lapMinutes.min;
  ui.lapMinutes.max = LIMITS.lapMinutes.max;
  ui.lapMinutes.value = config.lapMinutes;
  ui.turnMinutes.min = LIMITS.turnMinutes.min;
  ui.turnMinutes.max = LIMITS.turnMinutes.max;
  ui.turnMinutes.value = config.turnMinutes;

  ui.settingsList.replaceChildren(...config.comparses.map(settingRow));
  refreshSettingsKeys();
}

// Una fila de la configuració. Cada control modifica directament la comparsa
// corresponent de `config` i en desa el canvi.
function settingRow(group, index, list) {
  const row = settingTemplate.content.firstElementChild.cloneNode(true);
  const field = (name) => row.querySelector(`.setting-${name}`);
  row.dataset.id = group.id;
  row.style.setProperty('--group-color', group.color);
  row.style.setProperty('--figure-scale', String(group.size));

  const present = field('present');
  present.checked = group.present;
  present.addEventListener('change', () => {
    group.present = present.checked;
    commitConfig();
  });

  const figure = field('figure');
  figure.setAttribute('aria-label', `Canvia la figura de ${group.name}`);
  fillFigure(field('figure-body'), group);
  figure.addEventListener('click', () => chooseFigure(group));

  // El nom s'aplica mentre s'escriu. Si es deixa buit, en sortir del camp
  // torna el que hi havia, perquè cap comparsa es quedi sense nom.
  const name = field('name');
  name.value = group.name;
  name.addEventListener('input', () => {
    const clean = name.value.trim().replace(/\s+/g, ' ');
    if (!clean) return;
    group.name = clean;
    figure.setAttribute('aria-label', `Canvia la figura de ${clean}`);
    commitConfig();
  });
  name.addEventListener('change', () => { name.value = group.name; });

  const color = field('color');
  color.value = group.color;
  color.addEventListener('input', () => {
    group.color = color.value;
    row.style.setProperty('--group-color', group.color);
    field('figure-body').style.setProperty('--group-color', group.color);
    commitConfig();
  });

  const size = field('size');
  const sizeValue = field('size-value');
  Object.assign(size, { min: LIMITS.size.min, max: LIMITS.size.max, step: LIMITS.size.step });
  size.value = group.size;
  sizeValue.textContent = `${Math.round(group.size * 100)} %`;
  size.addEventListener('input', () => {
    group.size = Number(size.value);
    sizeValue.textContent = `${Math.round(group.size * 100)} %`;
    row.style.setProperty('--figure-scale', String(group.size));
    commitConfig();
  });

  const left = field('left');
  left.checked = group.facesLeft;
  left.addEventListener('change', () => {
    group.facesLeft = left.checked;
    commitConfig();
  });

  const up = field('up');
  const down = field('down');
  up.disabled = index === 0;
  down.disabled = index === list.length - 1;
  up.addEventListener('click', () => move(group, -1, 'up'));
  down.addEventListener('click', () => move(group, 1, 'down'));

  const removeImage = field('remove-image');
  removeImage.hidden = !group.customImage;
  removeImage.addEventListener('click', async () => {
    try { await deleteImage(group.id); } catch { /* Si no hi era, ja està bé. */ }
    group.customImage = false;
    setCustomFigure(group.id, null);
    commitConfig({ structure: true });
    announce(`${group.name} torna a tenir la figura inicial`);
  });

  // Qualsevol comparsa es pot esborrar. Les inicials es recuperen amb el botó
  // de restaurar els valors inicials.
  const remove = field('delete');
  remove.addEventListener('click', () => deleteComparsa(group));

  return row;
}

// Actualitza la tecla de cada fila i el recompte de presents, que depenen de
// quines comparses vénen i en quin ordre.
function refreshSettingsKeys() {
  let next = 0;
  for (const row of ui.settingsList.children) {
    const group = byId.get(row.dataset.id);
    const shortcut = group.present ? SHORTCUTS[next++] : null;
    row.classList.toggle('is-absent', !group.present);
    const key = row.querySelector('.setting-key');
    key.textContent = shortcut ? shortcut.label : group.present ? '·' : '';
    key.title = shortcut ? `Tecla ${shortcut.label}` : group.present ? 'Sense tecla: es pot clicar a la llista' : '';
  }
  const present = presentComparses(config).length;
  ui.presentCount.textContent = `${present} de ${config.comparses.length} assisteixen`;
}

// Mou una comparsa amunt o avall i manté el focus al mateix botó, perquè es
// pugui moure diverses posicions seguides.
function move(group, step, button) {
  const from = config.comparses.indexOf(group);
  const to = from + step;
  if (to < 0 || to >= config.comparses.length) return;
  config.comparses.splice(from, 1);
  config.comparses.splice(to, 0, group);
  commitConfig({ structure: true });
  const row = ui.settingsList.querySelector(`[data-id="${group.id}"]`);
  const target = row.querySelector(`.setting-${button}`);
  (target.disabled ? row.querySelector(`.setting-${button === 'up' ? 'down' : 'up'}`) : target).focus();
}

ui.addComparsa.addEventListener('click', () => {
  const group = newComparsa(config);
  config.comparses.push(group);
  commitConfig({ structure: true });
  const row = ui.settingsList.lastElementChild;
  const name = row.querySelector('.setting-name');
  // Només ha de fer scroll el contingut de la configuració, no tot el diàleg:
  // Safari, amb scrollIntoView() o focus(), també movia el diàleg i la
  // capçalera amb el botó «Torna a la cursa» quedava fora de la pantalla.
  const body = ui.settings.querySelector('.settings-body');
  const offset = row.getBoundingClientRect().top - body.getBoundingClientRect().top;
  body.scrollTo({ top: body.scrollTop + offset - body.clientHeight / 2, behavior: 'smooth' });
  name.focus({ preventScroll: true });
  name.select();
});

// Per si de cas: el diàleg de configuració no ha de fer mai scroll (ho fa el
// seu contingut). Si algun navegador el mou, el tornem a dalt.
ui.settings.addEventListener('scroll', () => {
  if (ui.settings.scrollTop !== 0) ui.settings.scrollTop = 0;
});

async function deleteComparsa(group) {
  const ok = await confirmAction({
    title: `Esborrar ${group.name}`,
    text: 'Desapareixerà de la llista, amb la figura pujada i el temps que portés. Si només no ve a aquesta reunió, n\'hi ha prou de desmarcar-la.',
    confirm: 'Sí, esborra-la',
  });
  if (!ok) return;
  config.comparses = config.comparses.filter(item => item !== group);
  setCustomFigure(group.id, null);
  try { await deleteImage(group.id); } catch { /* Si no hi era, ja està bé. */ }
  commitConfig({ structure: true });
  announce(`S'ha esborrat ${group.name}`);
}

// Figures pujades. Es fa servir un sol selector de fitxers per a totes les
// comparses; `figureTarget` recorda per a quina s'ha obert.
let figureTarget = null;

function chooseFigure(group) {
  figureTarget = group;
  ui.figureFile.value = '';
  ui.figureFile.click();
}

ui.figureFile.addEventListener('change', async () => {
  const file = ui.figureFile.files[0];
  const group = figureTarget;
  figureTarget = null;
  if (!file || !group) return;
  try {
    const blob = await prepareImage(file);
    await putImage(group.id, blob);
    group.customImage = true;
    setCustomFigure(group.id, blob);
    commitConfig({ structure: true });
    announce(`Nova figura per a ${group.name}`);
  } catch (error) {
    announce(error.message || 'No s\'ha pogut desar la figura');
  }
});

// Temps de la volta i de l'avís. Si el valor és fora de marges, es corregeix
// i es mostra corregit.
for (const [input, key] of [[ui.lapMinutes, 'lapMinutes'], [ui.turnMinutes, 'turnMinutes']]) {
  input.addEventListener('change', () => {
    const { min, max } = LIMITS[key];
    const value = Math.round(Number(input.value));
    config[key] = Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : config[key];
    input.value = config[key];
    commitConfig();
  });
}

// Exporta la configuració i les figures pujades a un fitxer JSON.
ui.exportConfig.addEventListener('click', async () => {
  const images = {};
  for (const group of config.comparses) {
    if (!group.customImage) continue;
    try {
      const blob = await getImage(group.id);
      if (blob) images[group.id] = await blobToDataUrl(blob);
    } catch { /* Aquesta figura no s'exporta, però la resta sí. */ }
  }
  const data = { app: 'cursa-comparses', version: 1, exportedAt: new Date().toISOString(), config, images };
  const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = `cursa-comparses-${new Date().toISOString().slice(0, 10)}.json`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  announce('Configuració exportada');
});

ui.importConfig.addEventListener('click', () => {
  ui.importFile.value = '';
  ui.importFile.click();
});

ui.importFile.addEventListener('change', async () => {
  const file = ui.importFile.files[0];
  if (!file) return;

  let data;
  try {
    data = JSON.parse(await file.text());
  } catch {
    data = null;
  }
  if (data?.app !== 'cursa-comparses' || !data.config) {
    announce('Aquest fitxer no és una configuració de la cursa');
    return;
  }

  const ok = await confirmAction({
    title: 'Importar la configuració',
    text: 'Substituirà la configuració i les figures pujades d\'aquest navegador per les del fitxer. Els temps de la reunió es conserven.',
    confirm: 'Sí, importa-la',
  });
  if (!ok) return;

  const next = normalizeConfig(data.config);
  try { await clearImages(); } catch { /* Sense IndexedDB no hi ha figures a esborrar. */ }
  for (const id of [...customFigures.keys()]) setCustomFigure(id, null);
  for (const group of next.comparses) {
    group.customImage = false;
    const image = data.images?.[group.id];
    if (!image) continue;
    try {
      const blob = await dataUrlToBlob(image);
      await putImage(group.id, blob);
      setCustomFigure(group.id, blob);
      group.customImage = true;
    } catch { /* Aquesta figura no s'importa; la comparsa farà servir la inicial. */ }
  }
  config = next;
  commitConfig({ structure: true });
  announce('Configuració importada');
});

ui.restoreConfig.addEventListener('click', async () => {
  const ok = await confirmAction({
    title: 'Tornar als valors inicials',
    text: 'Tornaran les 17 comparses inicials, totes presents, amb els noms, colors, mides i figures inicials. S\'esborraran les comparses afegides i les figures pujades. Els temps de la reunió es conserven.',
    confirm: 'Sí, restaura',
  });
  if (!ok) return;
  try { await clearImages(); } catch { /* Sense IndexedDB no hi ha figures a esborrar. */ }
  for (const id of [...customFigures.keys()]) setCustomFigure(id, null);
  config = defaultConfig();
  commitConfig({ structure: true });
  announce('S\'han restaurat els valors inicials');
});

// Demana confirmació amb un diàleg propi (no el del navegador, que trenca la
// pantalla completa i no segueix l'estil de l'aplicació). Retorna si s'ha acceptat.
function confirmAction({ title, text, confirm }) {
  ui.confirmTitle.textContent = title;
  ui.confirmText.textContent = text;
  ui.confirmOk.textContent = confirm;
  ui.confirmDialog.returnValue = '';
  ui.confirmDialog.showModal();
  return new Promise(resolve => {
    ui.confirmDialog.addEventListener('close', () => resolve(ui.confirmDialog.returnValue === 'ok'), { once: true });
  });
}

/* 8. Desament, pantalla encesa i funcionament sense connexió -------------- */

const statusParts = { saving: 'Desat en aquest dispositiu', awake: '', offline: '' };
let statusTimer = null;

function showStatus() {
  ui.status.textContent = Object.values(statusParts).filter(Boolean).join(' · ');
}

// Mostra un missatge breu a la barra d'estat i l'anuncia als lectors de pantalla.
function announce(message) {
  ui.announcement.textContent = message;
  ui.status.textContent = message;
  clearTimeout(statusTimer);
  statusTimer = setTimeout(showStatus, 3000);
}

function save() {
  try {
    storage.setItem(STORAGE_KEY, JSON.stringify({
      times: race.snapshot(),
      lastActiveId: race.lastActiveId,
      topic: topic.text,
      topicStart: topic.start,
    }));
  } catch {
    statusParts.saving = 'Aquest navegador no permet desar';
    showStatus();
  }
}

setInterval(save, 1000);
document.addEventListener('visibilitychange', save);
window.addEventListener('pagehide', save);

keepScreenAwake((state) => {
  statusParts.awake = {
    active: 'Pantalla sempre encesa',
    unsupported: 'Revisa que la pantalla no s\'apagui',
    denied: 'Revisa que la pantalla no s\'apagui',
    released: '',
  }[state];
  showStatus();
});

// El service worker guarda una còpia de l'aplicació al navegador perquè
// funcioni sense connexió. Només es pot registrar si la pàgina se serveix per
// HTTPS o des de localhost.
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('./sw.js').then(() => {
    statusParts.offline = 'Funciona sense connexió';
    showStatus();
  }).catch(() => { /* Sense service worker, l'aplicació funciona igual amb connexió. */ });
}

// Abans de pintar res, esperem les figures pujades, perquè no surti la carpa
// un moment. Si la base de dades triga massa, comencem igualment.
await Promise.race([loadCustomFigures(), new Promise(resolve => setTimeout(resolve, 1500))]);
syncRaceWithConfig();
buildStage();
showStatus();
