export const COMPARSES = [
  ['tabaleres', 'Tabaleres', 'TA', '#e6ad65'],
  ['maquinistes', 'Maquinistes', 'MA', '#8fb1c0'],
  ['cairurs-i-rodons', 'Cairurs i rodons', 'CR', '#d29dba'],
  ['capgrossos', 'Capgrossos', 'CA', '#b5c87c'],
  ['gegants', 'Gegants', 'GE', '#da906c'],
  ['grallers', 'Grallers', 'GR', '#b19acd'],
  ['drac', 'Drac', 'DR', '#77b99b'],
  ['dragonets', 'Dragonets', 'DT', '#a6c997'],
  ['diables', 'Diables', 'DI', '#e27d78'],
  ['banda-gargoles', 'Banda gàrgoles', 'BG', '#91afcf'],
  ['emmb', 'EMMB', 'EM', '#ccb578'],
  ['castellers', 'Castellers', 'CS', '#bc8eac'],
  ['rem', 'REM', 'RE', '#7cbbbe'],
  ['ovella-barraques', 'Ovella barraques', 'OB', '#d4c8a2'],
  ['esbart', 'Esbart', 'ES', '#d09d87'],
  ['sardanistes', 'Sardanistes', 'SA', '#9babd5'],
  ['bastoners', 'Bastoners', 'BA', '#a6bd80'],
].map(([id, name, initials, color]) => ({ id, name, initials, color, image: null }));

export const STORAGE_KEY = 'cursa-comparses-v1';
export function formatTime(ms) {
  const seconds = Math.floor(Math.max(0, ms) / 1000);
  const minutes = Math.floor(seconds / 60);
  return `${String(minutes).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;
}

// A monotonic clock keeps a running turn accurate even when browser frames are delayed.
export class Race {
  constructor(times = {}, clock = () => performance.now()) {
    this.times = Object.fromEntries(COMPARSES.map(({ id }) => [id,
      Number.isFinite(times[id]) && times[id] >= 0 ? times[id] : 0]));
    this.clock = clock;
    this.activeId = null;
    this.startedAt = null;
  }
  snapshot() {
    const times = { ...this.times };
    if (this.activeId) times[this.activeId] += Math.max(0, this.clock() - this.startedAt);
    return times;
  }
  pause() {
    this.times = this.snapshot();
    this.activeId = null;
    this.startedAt = null;
  }
  select(id) {
    if (!Object.hasOwn(this.times, id)) return;
    const wasActive = this.activeId === id;
    this.pause();
    if (!wasActive) {
      this.activeId = id;
      this.startedAt = this.clock();
    }
  }
  reset() {
    this.pause();
    Object.keys(this.times).forEach(id => { this.times[id] = 0; });
  }
}

export function getScale(times) {
  const max = Math.max(0, ...Object.values(times));
  let scale = 180000;
  while (max > scale * 0.85) scale *= 2;
  return scale;
}
