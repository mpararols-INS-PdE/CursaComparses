// Lògica de la cursa, sense res del navegador.
//
// Aquest fitxer no toca mai el DOM. Així es pot provar amb Node (race.test.js)
// i qualsevol canvi a la interfície no pot trencar el càlcul dels temps.

// La llista de comparses i els seus valors inicials són a config.js. Aquí
// només treballem amb els seus identificadors.

// Tecles per donar la paraula a les comparses que assisteixen, en l'ordre de
// la llista. Primer la fila dels números, després la de sota (Q, W, E...) i
// així successivament, perquè les primeres queden a l'abast d'una mà. La F no
// hi és perquè ja serveix per a la pantalla completa. Fem servir `code` i no la
// lletra escrita perquè així funciona igual amb qualsevol distribució de teclat.
export const SHORTCUTS = [
  ['Digit1', '1'], ['Digit2', '2'], ['Digit3', '3'], ['Digit4', '4'], ['Digit5', '5'],
  ['Digit6', '6'], ['Digit7', '7'], ['Digit8', '8'], ['Digit9', '9'], ['Digit0', '0'],
  ['KeyQ', 'Q'], ['KeyW', 'W'], ['KeyE', 'E'], ['KeyR', 'R'], ['KeyT', 'T'],
  ['KeyY', 'Y'], ['KeyU', 'U'], ['KeyI', 'I'], ['KeyO', 'O'], ['KeyP', 'P'],
  ['KeyA', 'A'], ['KeyS', 'S'], ['KeyD', 'D'], ['KeyG', 'G'], ['KeyH', 'H'],
  ['KeyJ', 'J'], ['KeyK', 'K'], ['KeyL', 'L'],
  ['KeyZ', 'Z'], ['KeyX', 'X'], ['KeyC', 'C'], ['KeyV', 'V'], ['KeyB', 'B'],
  ['KeyN', 'N'], ['KeyM', 'M'],
].map(([code, label]) => ({ code, label }));

export const STORAGE_KEY = 'cursa-comparses-v1';

// Quants canvis recordem per poder desfer. N'hi ha prou amb una bona estona de
// reunió, i així la memòria no creix indefinidament.
export const UNDO_LIMIT = 100;

// Les figures es busquen per convenció: assets/comparses/<identificador>.png.
// Ha de ser un PNG retallat, amb el fons transparent, perquè la figura es
// passeja per la plaça. Si el fitxer no existeix, surt el camell. Per afegir
// una figura nova només cal deixar-la a la carpeta amb el nom correcte.
export function photoPath(id) {
  return `./assets/comparses/${id}.png`;
}

export function formatTime(ms) {
  const seconds = Math.floor(Math.max(0, ms) / 1000);
  const minutes = Math.floor(seconds / 60);
  return `${String(minutes).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;
}

// El cronòmetre de la reunió.
//
// No sumem temps a cada tic: guardem el moment en què ha començat el torn
// actiu i, quan cal saber el temps, fem «ara menys inici». Així, encara que el
// navegador alenteixi la pàgina, no es perd ni un segon.
//
// La cursa porta el compte de totes les comparses configurades, vinguin o no
// a la reunió: si se n'amaga una i es torna a mostrar, recupera el seu temps.
//
// El rellotge arriba com a paràmetre perquè els tests puguin simular una
// reunió sencera en mil·lisegons.
export class Race {
  constructor(ids, times = {}, clock = () => performance.now()) {
    this.times = {};
    this.clock = clock;
    this.activeId = null;
    this.startedAt = null;
    // L'última comparsa que ha parlat, per poder reprendre el torn amb una tecla.
    this.lastActiveId = null;
    // Cada entrada és una foto de l'estat just abans d'un canvi.
    this.history = [];
    this.setIds(ids, times);
  }

  // Actualitza quines comparses existeixen, per exemple quan se n'afegeix o se
  // n'esborra una a la configuració. Les que ja hi eren conserven el temps; les
  // noves comencen a zero o amb el temps de `times`, si n'hi ha un de vàlid.
  // Si s'esborra la que té la paraula, el torn queda en pausa.
  setIds(ids, times = {}) {
    if (this.activeId && !ids.includes(this.activeId)) this.#stop();
    // Fem servir els temps acumulats i no `snapshot()`: el torn en marxa
    // continua igual i ja se li comptarà quan acabi.
    const current = this.times;
    this.times = Object.fromEntries(ids.map(id => [id,
      Object.hasOwn(current, id) ? current[id] : validTime(times[id])]));
    if (!ids.includes(this.lastActiveId)) this.lastActiveId = null;
  }

  // Els temps de totes les comparses en aquest instant, sense modificar res.
  snapshot() {
    const times = { ...this.times };
    if (this.activeId) times[this.activeId] += Math.max(0, this.clock() - this.startedAt);
    return times;
  }

  get canUndo() {
    return this.history.length > 0;
  }

  // Dona o treu la paraula. Si la comparsa ja la tenia, el torn queda en pausa.
  select(id) {
    if (!Object.hasOwn(this.times, id)) return;
    const wasActive = this.activeId === id;
    this.#remember(wasActive ? 'pause' : 'select');
    this.#stop();
    if (!wasActive) this.#start(id);
  }

  pause() {
    if (!this.activeId) return;
    this.#remember('pause');
    this.#stop();
  }

  // Torna a donar la paraula a l'última comparsa que l'ha tinguda.
  resume() {
    if (this.activeId || !this.lastActiveId) return;
    this.select(this.lastActiveId);
  }

  // Pausa si hi ha algú parlant i, si no, reprèn. És el que fa la barra d'espai.
  toggle() {
    if (this.activeId) this.pause();
    else this.resume();
  }

  reset() {
    this.#remember('reset');
    this.#stop();
    Object.keys(this.times).forEach(id => { this.times[id] = 0; });
    this.lastActiveId = null;
  }

  // Desfà l'últim canvi i retorna quin era, o null si no hi havia res a desfer.
  //
  // El cas típic és haver premut la comparsa equivocada. Desfer-ho torna a
  // l'estat d'aquell moment: el temps que hagi passat des de llavors és per a
  // qui tenia la paraula abans. Si abans estava en pausa, aquest temps no
  // compta per a ningú.
  undo() {
    const previous = this.history.pop();
    if (!previous) return null;
    // Només recuperem les comparses que encara existeixen; les afegides
    // després d'aquell moment hi tornen a zero.
    this.times = Object.fromEntries(Object.keys(this.times).map(id => [id, validTime(previous.times[id])]));
    const exists = (id) => Object.hasOwn(this.times, id);
    this.activeId = exists(previous.activeId) ? previous.activeId : null;
    this.startedAt = this.activeId ? previous.at : null;
    this.lastActiveId = exists(previous.lastActiveId) ? previous.lastActiveId : null;
    return previous.action;
  }

  #remember(action) {
    const at = this.clock();
    this.history.push({
      action,
      at,
      times: this.snapshot(),
      activeId: this.activeId,
      lastActiveId: this.lastActiveId,
    });
    if (this.history.length > UNDO_LIMIT) this.history.shift();
  }

  #start(id) {
    this.activeId = id;
    this.lastActiveId = id;
    this.startedAt = this.clock();
  }

  // Quant fa que dura el torn actual, sense comptar les pauses anteriors.
  // Serveix per avisar quan algú s'allarga massa.
  get turnTime() {
    return this.activeId ? Math.max(0, this.clock() - this.startedAt) : 0;
  }

  #stop() {
    this.times = this.snapshot();
    this.activeId = null;
    this.startedAt = null;
  }
}

function validTime(value) {
  return Number.isFinite(value) && value >= 0 ? value : 0;
}

// Quantes voltes senceres porta una comparsa i quina part de la volta actual
// ha fet (de 0 a 1). `lapMs` és el temps de paraula que val una volta, que es
// tria a la configuració.
//
// La mida de la volta no depèn de la reunió: quan una comparsa la completa, en
// comença una altra i se li compta. Així les figures no salten mai enrere, com
// passaria si la volta s'anés allargant a mesura que avança la reunió.
export function lapProgress(ms, lapMs) {
  const safe = Math.max(0, ms);
  return { laps: Math.floor(safe / lapMs), fraction: (safe % lapMs) / lapMs };
}
