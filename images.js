// Figures pujades des de la pàgina de configuració.
//
// Les imatges no caben bé al localStorage (té un límit d'uns 5 MB i només
// guarda text), així que es guarden a IndexedDB, la base de dades del
// navegador. Cada imatge es desa amb l'identificador de la comparsa.
//
// Igual que la resta de dades, queden en aquest navegador i en aquest
// ordinador. Per passar-les a un altre cal exportar la configuració.

const DB_NAME = 'cursa-comparses';
const STORE = 'figures';

// Mida màxima del costat llarg de la figura. Les del projecte són de 360 px;
// amb el doble n'hi ha de sobres per a un projector i ocupen poc.
const MAX_SIDE = 720;

let database = null;

function open() {
  database ??= new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  return database;
}

// Fa una operació dins d'una transacció i espera que acabi del tot.
async function run(mode, action) {
  const db = await open();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(STORE, mode);
    const request = action(transaction.objectStore(STORE));
    transaction.oncomplete = () => resolve(request?.result);
    transaction.onerror = () => reject(transaction.error);
    transaction.onabort = () => reject(transaction.error);
  });
}

export function getImage(id) {
  return run('readonly', store => store.get(id));
}

export function putImage(id, blob) {
  return run('readwrite', store => store.put(blob, id));
}

export function deleteImage(id) {
  return run('readwrite', store => store.delete(id));
}

export function clearImages() {
  return run('readwrite', store => store.clear());
}

// Prepara una imatge triada per l'usuari: comprova que es pot llegir, la
// redueix si és massa gran i la torna en PNG, que conserva la transparència.
// Si no és una imatge vàlida, llança un error amb un missatge per mostrar.
export async function prepareImage(file) {
  if (!file.type.startsWith('image/')) throw new Error('El fitxer no és una imatge.');
  let bitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    throw new Error('No s\'ha pogut llegir la imatge.');
  }

  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  if (scale === 1 && file.type === 'image/png') {
    bitmap.close();
    return file;
  }

  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return new Promise((resolve, reject) => {
    canvas.toBlob(blob => (blob ? resolve(blob) : reject(new Error('No s\'ha pogut convertir la imatge.'))), 'image/png');
  });
}

// Conversions per exportar i importar: dins d'un fitxer JSON les imatges
// viatgen com a text (data URL).
export function blobToDataUrl(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

export async function dataUrlToBlob(dataUrl) {
  if (typeof dataUrl !== 'string' || !dataUrl.startsWith('data:image/')) throw new Error('Imatge no vàlida.');
  const response = await fetch(dataUrl);
  return response.blob();
}
