// Ajustes de conexión: URL y token solo en el almacenamiento local del dispositivo (nunca en el repo).
const KEY = 'md-settings';

export function loadSettings(storage = globalThis.localStorage) {
  try {
    const raw = JSON.parse(storage.getItem(KEY) ?? 'null');
    if (raw && typeof raw.url === 'string' && typeof raw.token === 'string') return { url: raw.url, token: raw.token };
  } catch {
    /* sin ajustes o almacenamiento no disponible */
  }
  return { url: '', token: '' };
}

export function saveSettings(settings, storage = globalThis.localStorage) {
  storage.setItem(KEY, JSON.stringify({ url: settings.url, token: settings.token }));
}

export function clearSettings(storage = globalThis.localStorage) {
  storage.removeItem(KEY);
}

/** Pide almacenamiento persistente. Devuelve 'persistente' | 'no-persistente' | 'no-disponible'. */
export async function requestPersistence(nav = globalThis.navigator) {
  if (!nav?.storage?.persist) return 'no-disponible';
  try {
    return (await nav.storage.persist()) ? 'persistente' : 'no-persistente';
  } catch {
    return 'no-disponible';
  }
}
