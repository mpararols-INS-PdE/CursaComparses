// Proves de la lògica de la cursa. S'executen amb `npm test` (Node 22 o més nou)
// i el desplegament a GitHub Pages no es fa si alguna falla.
//
// Totes fan servir un rellotge fals (`now`) per poder avançar el temps a mà.

import test from 'node:test';
import assert from 'node:assert/strict';
import { Race, SHORTCUTS, formatTime, lapProgress, photoPath } from './race.js';
import { defaultConfig, normalizeConfig, loadConfig, saveConfig, presentComparses, newComparsa, slugify, CONFIG_KEY, LIMITS } from './config.js';
import { createTrack } from './plaza.js';

const COMPARSES = defaultConfig().comparses;
const IDS = COMPARSES.map(group => group.id);
const LAP_MS = 5 * 60 * 1000;

test('hi ha 17 comparses inicials amb identificadors únics', () => {
  assert.equal(COMPARSES.length, 17);
  assert.equal(new Set(IDS).size, 17);
  assert.ok(!IDS.includes('castellers'), 'Castellers va com a Esperxats de l’Estany');
});

test('hi ha tecles de sobres i cap no es repeteix ni trepitja la F', () => {
  assert.ok(SHORTCUTS.length >= 30);
  assert.equal(new Set(SHORTCUTS.map(key => key.code)).size, SHORTCUTS.length);
  assert.ok(!SHORTCUTS.some(key => key.code === 'KeyF'));
});

test('les figures es busquen pel nom de la comparsa, en PNG', () => {
  assert.equal(photoPath('drac'), './assets/comparses/drac.png');
});

test('en canviar de torn, el temps va a la comparsa que parlava', () => {
  let now = 0;
  const race = new Race(IDS, {}, () => now);
  race.select('tabaleres');
  now = 12500;
  race.select('drac');
  now = 20000;
  assert.equal(race.snapshot().tabaleres, 12500);
  assert.equal(race.snapshot().drac, 7500);
  race.pause();
  now = 30000;
  assert.equal(race.snapshot().drac, 7500);
  race.select('tabaleres');
  now = 31000;
  assert.equal(race.snapshot().tabaleres, 13500);
});

test('tornar a prémer la comparsa activa la pausa i un nom desconegut no fa res', () => {
  let now = 100;
  const race = new Race(IDS, {}, () => now);
  race.select('gegants');
  now = 2100;
  race.select('desconeguda');
  assert.equal(race.activeId, 'gegants');
  race.select('gegants');
  assert.equal(race.activeId, null);
  assert.equal(race.snapshot().gegants, 2000);
});

test('la barra d\'espai pausa i reprèn la mateixa comparsa', () => {
  let now = 0;
  const race = new Race(IDS, {}, () => now);
  race.toggle();
  assert.equal(race.activeId, null, 'sense ningú abans, no hi ha res a reprendre');
  race.select('emmb');
  now = 5000;
  race.toggle();
  assert.equal(race.activeId, null);
  now = 60000;
  race.toggle();
  assert.equal(race.activeId, 'emmb');
  now = 62000;
  assert.equal(race.snapshot().emmb, 7000);
});

test('una sessió recuperada comença en pausa i ignora temps desats invàlids', () => {
  const race = new Race(IDS, { tabaleres: 32000, drac: -7, emmb: 'malament', gegants: Infinity });
  assert.equal(race.activeId, null);
  assert.equal(race.snapshot().tabaleres, 32000);
  assert.equal(race.snapshot().drac, 0);
  assert.equal(race.snapshot().emmb, 0);
  assert.equal(race.snapshot().gegants, 0);
});

test('reiniciar posa tots els temps a zero i atura el rellotge', () => {
  let now = 0;
  const race = new Race(IDS, { drac: 9000 }, () => now);
  race.select('drac');
  now = 1000;
  race.reset();
  now = 100000;
  assert.equal(race.activeId, null);
  assert.ok(Object.values(race.snapshot()).every(time => time === 0));
});

test('desfer una comparsa equivocada torna el temps a qui parlava abans', () => {
  let now = 0;
  const race = new Race(IDS, {}, () => now);
  race.select('drac');
  now = 10000;
  race.select('grallers'); // Volíem prémer Dragonets.
  now = 13000;
  assert.equal(race.undo(), 'select');
  assert.equal(race.activeId, 'drac');
  assert.equal(race.snapshot().drac, 13000);
  assert.equal(race.snapshot().grallers, 0);
  race.select('dragonets');
  now = 15000;
  assert.equal(race.snapshot().dragonets, 2000);
});

test('desfer una pausa reprèn el torn sense perdre el temps de la pausa', () => {
  let now = 0;
  const race = new Race(IDS, {}, () => now);
  race.select('esbart');
  now = 4000;
  race.pause();
  now = 9000;
  race.undo();
  assert.equal(race.activeId, 'esbart');
  assert.equal(race.snapshot().esbart, 9000);
});

test('desfer un reinici recupera tots els temps', () => {
  let now = 0;
  const race = new Race(IDS, { esbart: 45000, emmb: 12000 }, () => now);
  race.reset();
  assert.equal(race.undo(), 'reset');
  assert.equal(race.snapshot().esbart, 45000);
  assert.equal(race.snapshot().emmb, 12000);
  assert.equal(race.undo(), null, 'ja no hi ha res més a desfer');
});

test('pausar quan ja està en pausa no omple l\'historial', () => {
  const race = new Race(IDS, {}, () => 0);
  race.pause();
  race.pause();
  assert.equal(race.canUndo, false);
});

test('si el navegador va lent no es perd temps ni es compta dues vegades', () => {
  let now = 0;
  const race = new Race(IDS, {}, () => now);
  race.select('drac');
  now = 3600500;
  assert.equal(race.snapshot().drac, 3600500);
  assert.equal(race.snapshot().drac, 3600500);
  assert.equal(formatTime(race.snapshot().drac), '60:00');
});

test('el temps es converteix en voltes senceres i part de la volta actual', () => {
  assert.deepEqual(lapProgress(0, LAP_MS), { laps: 0, fraction: 0 });
  assert.deepEqual(lapProgress(LAP_MS / 4, LAP_MS), { laps: 0, fraction: 0.25 });
  assert.deepEqual(lapProgress(LAP_MS * 2 + LAP_MS / 2, LAP_MS), { laps: 2, fraction: 0.5 });
  assert.deepEqual(lapProgress(-500, LAP_MS), { laps: 0, fraction: 0 });
  assert.equal(formatTime(65999), '01:05');
});

test('la volta a la plaça comença a la sortida i hi torna', () => {
  const track = createTrack(1000, 600, 50, 100);
  const start = track.pointAt(0);
  assert.equal(start.x, 500);
  assert.equal(start.y, 550);
  const end = track.pointAt(track.length);
  assert.ok(Math.abs(end.x - 500) < 1e-9 && Math.abs(end.y - 550) < 1e-9);
  // Perímetre: quatre costats rectes més un cercle sencer repartit en quatre cantonades.
  const straight = 2 * (900 - 200) + 2 * (500 - 200);
  assert.ok(Math.abs(track.length - (straight + 2 * Math.PI * 100)) < 1e-9);
});

// `+ 0` converteix el -0 dels càlculs en 0, que per a la prova és el mateix.
test('la volta va en sentit contrari a les agulles del rellotge i la normal apunta enfora', () => {
  const track = createTrack(1000, 600, 50, 100);
  const right = track.pointAt(track.length / 4);
  assert.ok(Math.abs(right.x - 950) < 1e-9, 'a un quart de volta som al costat dret');
  assert.deepEqual(right.normal.map(n => Math.round(n) + 0), [1, 0]);
  const top = track.pointAt(track.length / 2);
  assert.ok(Math.abs(top.x - 500) < 1e-9 && Math.abs(top.y - 50) < 1e-9, 'a mitja volta som al mig de dalt');
  assert.deepEqual(top.normal.map(n => Math.round(n) + 0), [0, -1]);
  const left = track.pointAt(track.length * 3 / 4);
  assert.ok(Math.abs(left.x - 50) < 1e-9, 'a tres quarts de volta som al costat esquerre');
  // Cap on avança: a baix cap a la dreta, a dalt cap a l'esquerra.
  assert.deepEqual(track.pointAt(1).heading.map(n => Math.round(n) + 0), [1, 0]);
  assert.deepEqual(top.heading.map(n => Math.round(n) + 0), [-1, 0]);
  assert.deepEqual(left.heading.map(n => Math.round(n) + 0), [0, 1]);
});

test('les mides de les figures són positives', () => {
  assert.ok(COMPARSES.every(group => group.size > 0));
});

test('afegir i esborrar comparses conserva els temps de les altres', () => {
  let now = 0;
  const race = new Race(['drac', 'rem'], { drac: 1000 }, () => now);
  race.select('rem');
  now = 3000;
  race.setIds(['drac', 'rem', 'nova']);
  now = 5000;
  assert.equal(race.activeId, 'rem', 'afegir-ne una no talla el torn');
  assert.deepEqual(race.snapshot(), { drac: 1000, rem: 5000, nova: 0 });
  race.setIds(['drac', 'nova']);
  assert.equal(race.activeId, null, 'esborrar la que parla posa el torn en pausa');
  assert.equal(race.lastActiveId, null);
  assert.deepEqual(race.snapshot(), { drac: 1000, nova: 0 });
});

test('desfer després d\'esborrar una comparsa no la fa tornar', () => {
  let now = 0;
  const race = new Race(['drac', 'rem'], {}, () => now);
  race.select('rem');
  now = 2000;
  race.select('drac');
  race.setIds(['drac']);
  race.undo();
  assert.equal(race.activeId, null);
  assert.deepEqual(Object.keys(race.snapshot()), ['drac']);
});

test('el temps del torn compta des de l\'últim cop que s\'ha donat la paraula', () => {
  let now = 0;
  const race = new Race(IDS, {}, () => now);
  race.select('drac');
  now = 4000;
  race.pause();
  now = 9000;
  race.resume();
  now = 10000;
  assert.equal(race.turnTime, 1000);
  race.pause();
  assert.equal(race.turnTime, 0);
});

/* Configuració ----------------------------------------------------------- */

test('la configuració inicial té totes les comparses presents, 2 minuts per volta i avís al minut', () => {
  const config = defaultConfig();
  assert.equal(config.lapMinutes, 2);
  assert.equal(config.turnMinutes, 1);
  assert.equal(presentComparses(config).length, 17);
  assert.ok(config.comparses.every(group => group.present && group.size > 0));
  assert.equal(config.comparses.find(group => group.id === 'gegants').size, 1.35);
  assert.equal(config.comparses.find(group => group.id === 'dragonets').facesLeft, true);
});

test('una configuració dolenta es corregeix en lloc de trencar l\'aplicació', () => {
  assert.deepEqual(normalizeConfig(null), defaultConfig());
  assert.deepEqual(normalizeConfig({ comparses: 'no' }), defaultConfig());

  const config = normalizeConfig({
    lapMinutes: 999,
    turnMinutes: -3,
    comparses: [
      { id: 'drac', name: '  Drac   de foc ', color: 'vermell', size: 50, present: false },
      { id: 'drac', name: 'Repetit' },
      { id: 'Amb Espais!', name: 'Invàlid' },
      { id: 'veinat', name: '', color: '#AABBCC', size: 0.1 },
    ],
  });
  assert.equal(config.lapMinutes, LIMITS.lapMinutes.max);
  assert.equal(config.turnMinutes, 0);
  const [drac, veinat, ...rest] = config.comparses;
  assert.deepEqual(drac, { id: 'drac', name: 'Drac de foc', color: '#77b99b', size: LIMITS.size.max, facesLeft: false, present: false, customImage: false });
  assert.equal(veinat.name, 'veinat');
  assert.equal(veinat.color, '#aabbcc');
  assert.equal(veinat.size, LIMITS.size.min);
  assert.equal(rest.length, 0, 'les inicials esborrades no tornen a aparèixer');
});

test('la configuració es desa i es torna a llegir igual', () => {
  const store = new Map();
  const storage = { getItem: key => store.get(key) ?? null, setItem: (key, value) => store.set(key, value) };
  assert.deepEqual(loadConfig(storage), defaultConfig());
  const config = defaultConfig();
  config.lapMinutes = 3;
  config.comparses[0].present = false;
  config.comparses.push(newComparsa(config, 'Trabucaires'));
  saveConfig(storage, config);
  assert.deepEqual(loadConfig(storage), config);
  store.set(CONFIG_KEY, '{no és json');
  assert.deepEqual(loadConfig(storage), defaultConfig());
});

test('les comparses noves tenen un identificador net i únic', () => {
  assert.equal(slugify('Esperxats de l’Estany'), 'esperxats-de-l-estany');
  assert.equal(slugify('Àliga  i Mulassa!'), 'aliga-i-mulassa');
  const config = defaultConfig();
  assert.equal(newComparsa(config, 'Drac').id, 'drac-2');
  assert.equal(newComparsa(config, '???').id, 'comparsa');
});
