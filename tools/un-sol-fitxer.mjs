// Genera una versió de la cursa en un sol fitxer HTML, que s'obre amb doble
// clic des de qualsevol ordinador (Windows, Mac, Linux) sense servidor ni Python.
//
// Per què cal: la web normal fa servir mòduls de JavaScript (`import`), i els
// navegadors no deixen carregar mòduls des d'un fitxer obert directament
// (file://). Aquí ho ajuntem tot en un únic document:
//
// - els mòduls, un darrere l'altre, dins d'un sol <script type="module"> en
//   línia (un script en línia no ha de carregar res, així que file:// el deixa
//   executar);
// - els estils, amb les fonts incrustades;
// - les figures, el logo i la icona, com a imatges incrustades (data URI).
//
// Ús, des de l'arrel del projecte, amb Node.js 22 o posterior:
//
//   npm run un-sol-fitxer
//
// El resultat és a `_site/cursa-comparses.html` (o al camí que es passi com a
// primer argument). No s'ha de desar al repositori: es genera quan cal.

import { readFileSync, readdirSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { dirname, extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const OUTPUT = resolve(process.argv[2] ?? join(ROOT, '_site', 'cursa-comparses.html'));

// Mòduls de què depèn app.js, en l'ordre en què s'han d'executar.
const MODULES = ['race.js', 'config.js', 'images.js', 'plaza.js', 'wake-lock.js'];

const MIME = {
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
};

const read = (file) => readFileSync(join(ROOT, file), 'utf8');

function dataUri(file) {
  const type = MIME[extname(file)];
  if (!type) throw new Error(`No sé incrustar ${file}`);
  return `data:${type};base64,${readFileSync(join(ROOT, file)).toString('base64')}`;
}

// Nom de variable intern per a cada mòdul: race.js → __race, wake-lock.js → __wake_lock.
const moduleVar = (file) => `__${file.replace(/\.js$/, '').replace(/\W/g, '_')}`;

// Converteix un mòdul en una funció que s'executa un cop i torna el que
// exporta. Així cada mòdul conserva les seves variables internes i no xoquen
// entre ells.
function wrapModule(file) {
  const source = read(file);
  if (/^\s*import\s/m.test(source)) throw new Error(`${file} importa altres mòduls; cal ampliar el generador.`);

  const names = [];
  const body = source.replace(
    /^export\s+((?:async\s+)?function\*?|class|const|let)\s+([A-Za-z_$][\w$]*)/gm,
    (_, kind, name) => {
      names.push(name);
      return `${kind} ${name}`;
    },
  );
  if (/^export\s/m.test(body)) throw new Error(`${file} té una forma d'exportar que el generador no entén.`);

  return `// ---- ${file} ----\nconst ${moduleVar(file)} = (() => {\n${body}\nreturn { ${names.join(', ')} };\n})();\n`;
}

// Les figures del projecte, incrustades. La cursa les busca amb photoPath(id);
// si una comparsa no en té, torna el camí normal, que no carregarà, i surt el
// camell del seu color, igual que a la web.
function figuresPatch() {
  const folder = join(ROOT, 'assets', 'comparses');
  const figures = {};
  for (const name of readdirSync(folder).sort()) {
    if (extname(name) === '.png') figures[name.replace(/\.png$/, '')] = dataUri(`assets/comparses/${name}`);
  }
  return `// ---- figures incrustades ----
{
  const figures = ${JSON.stringify(figures)};
  const original = ${moduleVar('race.js')}.photoPath;
  ${moduleVar('race.js')}.photoPath = (id) => figures[id] ?? original(id);
}
`;
}

// app.js: els `import { a, b } from './x.js'` passen a llegir del mòdul ja
// carregat. Com que és un script de tipus mòdul, el `await` del final hi funciona.
function appScript() {
  const source = read('app.js').replace(
    /^import\s*\{([^}]*)\}\s*from\s*'\.\/([\w-]+\.js)';?/gm,
    (_, names, file) => {
      if (!MODULES.includes(file)) throw new Error(`app.js importa ${file}, que no és a la llista de mòduls.`);
      return `const {${names}} = ${moduleVar(file)};`;
    },
  );
  if (/^import\s/m.test(source)) throw new Error('app.js té un import que el generador no entén.');
  return `// ---- app.js ----\n${source}`;
}

// Dins d'un <script> o <style> en línia no hi pot aparèixer `</script` ni `</style`.
const safeInline = (text, tag) => text.replace(new RegExp(`</${tag}`, 'gi'), `<\\/${tag}`);

function build() {
  const styles = read('styles.css').replace(
    /url\('\.\/(assets\/[^']+)'\)/g,
    (_, file) => `url('${dataUri(file)}')`,
  );

  const script = [
    '// Versió d\'un sol fitxer generada per tools/un-sol-fitxer.mjs. No l\'editis a mà.',
    ...MODULES.map(wrapModule),
    figuresPatch(),
    appScript(),
  ].join('\n');

  let html = read('index.html');
  const replace = (pattern, value) => {
    if (!pattern.test(html)) throw new Error(`No trobo ${pattern} a index.html.`);
    html = html.replace(pattern, () => value);
  };

  // El manifest, la precàrrega de fonts i la icona d'Apple només tenen sentit
  // a la web publicada.
  replace(/^\s*<link rel="manifest"[^>]*>\n/m, '');
  replace(/^\s*<link rel="apple-touch-icon"[^>]*>\n/m, '');
  html = html.replace(/^\s*<link rel="preload"[^>]*>\n/gm, '');

  replace(/<link rel="stylesheet" href="\.\/styles\.css">/, `<style>\n${safeInline(styles, 'style')}\n</style>`);
  replace(/<script type="module" src="\.\/app\.js"><\/script>/, `<script type="module">\n${safeInline(script, 'script')}\n</script>`);

  // La resta de fitxers d'assets/ que surten a l'HTML (icona, logo).
  html = html.replace(/(href|src)="\.\/(assets\/[^"]+)"/g, (_, attr, file) => `${attr}="${dataUri(file)}"`);

  const leftovers = html.match(/(?:href|src)="\.\/[^"]+"/g);
  if (leftovers) throw new Error(`Encara queden fitxers externs: ${leftovers.join(', ')}`);

  if (!existsSync(dirname(OUTPUT))) mkdirSync(dirname(OUTPUT), { recursive: true });
  writeFileSync(OUTPUT, html);
  const size = (Buffer.byteLength(html) / 1024 / 1024).toFixed(1);
  console.log(`Fet: ${OUTPUT} (${size} MB)`);
}

build();
