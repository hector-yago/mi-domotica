// Último estado conocido de las entidades, para mostrarlo sin conexión.
const KEY = 'md-state-cache';

export function saveStates(states, now = Date.now(), storage = globalThis.localStorage, rooms = {}) {
  try {
    storage.setItem(KEY, JSON.stringify({ savedAt: now, states, rooms }));
  } catch {
    /* cuota llena o sin almacenamiento: la caché es opcional */
  }
}

export function loadStates(storage = globalThis.localStorage) {
  try {
    const raw = JSON.parse(storage.getItem(KEY) ?? 'null');
    if (raw && Array.isArray(raw.states)) return { savedAt: Number(raw.savedAt) || 0, states: raw.states, rooms: raw.rooms && typeof raw.rooms === 'object' ? raw.rooms : {} };
  } catch {
    /* caché ilegible */
  }
  return null;
}

export function clearStates(storage = globalThis.localStorage) {
  storage.removeItem(KEY);
}
