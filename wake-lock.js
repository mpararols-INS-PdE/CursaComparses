// Manté la pantalla encesa mentre la pàgina és visible.
//
// En una reunió pot passar molta estona sense que ningú toqui l'ordinador, i
// si la pantalla s'apaga el projector es queda en negre. L'API Wake Lock ho
// evita. El navegador allibera el bloqueig cada cop que la pestanya deixa de
// ser visible, així que el tornem a demanar quan torna a primer pla.
//
// Està disponible a Chrome, Edge i Safari (des de la 16.4) i a Firefox (des de
// la 126). On no n'hi ha, la cursa funciona igual però cal ajustar l'estalvi
// d'energia de l'ordinador a mà.

export function keepScreenAwake(onChange = () => {}) {
  if (!('wakeLock' in navigator)) {
    onChange('unsupported');
    return;
  }

  let lock = null;

  async function request() {
    if (document.visibilityState !== 'visible' || lock) return;
    try {
      lock = await navigator.wakeLock.request('screen');
      onChange('active');
      lock.addEventListener('release', () => {
        lock = null;
        onChange('released');
      });
    } catch {
      // Passa, per exemple, amb la bateria molt baixa. Ho tornarem a provar
      // en el proper canvi de visibilitat.
      onChange('denied');
    }
  }

  document.addEventListener('visibilitychange', request);
  // Alguns navegadors només ho permeten després que l'usuari hagi interactuat
  // amb la pàgina. Si el primer intent falla, el primer clic o tecla ho resol.
  document.addEventListener('pointerdown', request);
  document.addEventListener('keydown', request);
  request();
}
