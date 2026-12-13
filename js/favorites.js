// Dispositivos favoritos (ids de entidad) en el almacenamiento local.
const KEY = 'md-favorites';

export function loadFavorites(storage = globalThis.localStorage) {
  try {
    const raw = JSON.parse(storage.getItem(KEY) ?? '[]');
    return Array.isArray(raw) ? raw.filter((x) => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

/** Alterna un favorito y devuelve la lista nueva. */
export function toggleFavorite(id, storage = globalThis.localStorage) {
  const cur = loadFavorites(storage);
  const next = cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id];
  try {
    storage.setItem(KEY, JSON.stringify(next));
  } catch {
    /* sin almacenamiento: no se guarda */
  }
  return next;
}
