// Configuració de la reunió: quines comparses hi ha, com es diuen, de quin
// color són, quina mida té la figura i quant temps val una volta.
//
// Fins ara tot això era fix dins del codi. Ara aquí hi ha els valors inicials
// i la manera de llegir-los, revisar-los i desar-los al navegador. La pàgina de
// configuració (app.js) només fa servir aquestes funcions. Com race.js, aquest
// fitxer no toca el DOM i es pot provar amb Node.

export const CONFIG_KEY = 'cursa-comparses-config-v1';

// Límits dels valors que es poden configurar. Fora d'aquests marges la plaça
// deixa de tenir sentit (figures que no es veuen o que tapen tot el carrer).
export const LIMITS = {
  size: { min: 0.4, max: 2, step: 0.05 },
  lapMinutes: { min: 1, max: 30 },
  turnMinutes: { min: 0, max: 30 },
  name: 40,
};

// Les comparses i entitats que vénen a la reunió, en l'ordre de la llista.
// És la configuració que es va deixar preparada el 6 de desembre de 2026. Cada
// entrada és:
// identificador, nom visible, color i, si cal, la mida de la figura i cap on
// mira a la foto.
//
// L'identificador no es pot canviar: és el que lliga els temps desats i el
// nom del fitxer de la figura (assets/comparses/<identificador>.png).
//
// La mida és relativa: 1 és la normal. Serveix perquè les figures guardin una
// proporció creïble entre elles, ja que totes les fotos es retallen a la
// mateixa mida. Per exemple, el gegant ha de ser més alt que un capgròs.
//
// `'esquerra'` indica que a la foto la figura mira cap a l'esquerra. Per
// defecte se suposa que mira cap a la dreta. Serveix perquè a la plaça totes
// mirin cap on caminen.
const DEFAULT_COMPARSES = [
  ['tabaleres', 'Tabaleres', '#e6ad65'],
  ['maquinistes', 'Maquinistes', '#8fb1c0'],
  ['cairuts-i-rodons', 'Cairuts i Rodons', '#d29dba', 1, 'esquerra'],
  ['capgrossos', 'Capgrossos', '#b5c87c', 0.75],
  ['gegants', 'Gegants', '#da906c', 1.35],
  ['grallers', 'Grallers', '#b19acd'],
  ['drac', 'Drac', '#77b99b', 0.8],
  ['dragonets', 'Dragonets', '#a6c997', 1, 'esquerra'],
  ['gargoles-de-foc', 'Gàrgoles de Foc', '#e27d78'],
  ['banda-gargoles', 'Banda gàrgoles', '#91afcf'],
  ['emmb', 'EMMB', '#ccb578'],
  ['esperxats-de-l-estany', 'Esperxats de l’Estany', '#bc8eac'],
  ['ovella-negra-de-barraques', 'Ovella Negra de Barraques', '#d4c8a2'],
  ['esbart', 'Esbart', '#d09d87'],
  ['sardanistes', 'Sardanistes', '#9babd5'],
  ['colla-bastonera-pal-trucs', 'Colla Bastonera Pal-Trucs', '#a6bd80'],
  ['cavallets', 'Cavallets', '#d9a38f'],
].map(([id, name, color, size = 1, facing = 'dreta']) => ({
  id,
  name,
  color,
  size,
  facesLeft: facing === 'esquerra',
  // Si ve a la reunió. Les que no hi són no surten ni a la plaça ni a la llista.
  present: true,
  // Si l'usuari n'ha pujat una figura des de la pàgina de configuració. La
  // imatge en si es guarda a part (images.js), perquè és massa gran.
  customImage: false,
}));

// Colors per a les comparses noves. Són de la mateixa família pastel que les
// de fàbrica, perquè no desentonin a la plaça.
const NEW_COLORS = ['#c9a0dc', '#8fc1a9', '#e0b080', '#9fb4e0', '#d8a0a8', '#b8c27a'];

export function defaultConfig() {
  return {
    version: 1,
    // Quants minuts de paraula val una volta sencera a la plaça.
    lapMinutes: 2,
    // Minuts que pot durar un torn seguit abans no s'avisi a la pantalla. Zero
    // vol dir que no hi ha avís.
    turnMinutes: 1,
    comparses: DEFAULT_COMPARSES.map(group => ({ ...group })),
  };
}

// Revisa una configuració que ve de fora (del navegador o d'un fitxer
// importat) i en torna una de correcta. Tot el que no s'entén es descarta o
// es substitueix pel valor inicial, de manera que l'aplicació no es pot quedar
// mai trencada per un fitxer mal fet.
//
// Qualsevol comparsa es pot esborrar, també les inicials. Per això aquí no
// s'hi torna a afegir cap de les que falten: si es vol recuperar la llista
// inicial, hi ha el botó de restaurar.
export function normalizeConfig(raw) {
  const base = defaultConfig();
  if (!raw || typeof raw !== 'object') return base;

  const defaults = new Map(base.comparses.map(group => [group.id, group]));
  const seen = new Set();
  const comparses = [];

  for (const item of Array.isArray(raw.comparses) ? raw.comparses : []) {
    if (!item || typeof item !== 'object') continue;
    const id = typeof item.id === 'string' ? item.id : '';
    if (!isValidId(id) || seen.has(id)) continue;
    seen.add(id);

    const fallback = defaults.get(id);
    comparses.push({
      id,
      name: cleanName(item.name) || fallback?.name || id,
      color: isColor(item.color) ? item.color.toLowerCase() : fallback?.color ?? NEW_COLORS[0],
      size: clamp(Number(item.size), LIMITS.size, fallback?.size ?? 1),
      facesLeft: typeof item.facesLeft === 'boolean' ? item.facesLeft : fallback?.facesLeft ?? false,
      present: typeof item.present === 'boolean' ? item.present : true,
      customImage: item.customImage === true,
    });
  }

  return {
    version: 1,
    lapMinutes: clamp(Number(raw.lapMinutes), LIMITS.lapMinutes, base.lapMinutes),
    turnMinutes: clamp(Number(raw.turnMinutes), LIMITS.turnMinutes, base.turnMinutes),
    // Si el que s'ha llegit no tenia cap comparsa vàlida, tornem a la llista
    // inicial: una reunió sense ningú no té sentit.
    comparses: comparses.length ? comparses : base.comparses,
  };
}

// Si el navegador no té res desat, o no es pot llegir, comencem amb els valors
// inicials. `storage` és un paràmetre perquè els tests puguin fer servir un
// objecte normal en lloc del localStorage.
export function loadConfig(storage) {
  try {
    const text = storage.getItem(CONFIG_KEY);
    return text ? normalizeConfig(JSON.parse(text)) : defaultConfig();
  } catch {
    return defaultConfig();
  }
}

export function saveConfig(storage, config) {
  storage.setItem(CONFIG_KEY, JSON.stringify(config));
}

// Les comparses que vénen a la reunió, en l'ordre de la llista.
export function presentComparses(config) {
  return config.comparses.filter(group => group.present);
}

// Crea una comparsa nova amb un nom provisional, a punt per afegir a la llista.
export function newComparsa(config, name = 'Nova comparsa') {
  const used = new Set(config.comparses.map(group => group.id));
  return {
    id: uniqueId(slugify(name) || 'comparsa', used),
    name,
    color: NEW_COLORS[config.comparses.length % NEW_COLORS.length],
    size: 1,
    facesLeft: false,
    present: true,
    customImage: false,
  };
}

// Converteix un nom en un identificador net: minúscules, sense accents i amb
// guions. «Esperxats de l’Estany» → «esperxats-de-l-estany».
export function slugify(text) {
  return String(text)
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
}

// Si l'identificador ja existeix, hi afegeix un número: «drac-2», «drac-3»...
export function uniqueId(base, used) {
  if (!used.has(base)) return base;
  let number = 2;
  while (used.has(`${base}-${number}`)) number++;
  return `${base}-${number}`;
}

function isValidId(id) {
  return /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id) && id.length <= 48;
}

function isColor(value) {
  return typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value);
}

function cleanName(value) {
  return typeof value === 'string' ? value.trim().replace(/\s+/g, ' ').slice(0, LIMITS.name) : '';
}

function clamp(value, { min, max }, fallback) {
  if (!Number.isFinite(value)) return fallback;
  return Math.min(max, Math.max(min, value));
}
