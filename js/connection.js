// Controlador de conexión (sin DOM): une ajustes, cliente HA y caché. Estados:
// 'unconfigured' | 'connecting' | 'connected' | 'offline' | 'auth-error'. Sin conexión, `controlsEnabled` es false.
import { callService, connectWs, fetchRooms, fetchStates, HaError, normalizeUrl } from './ha-client.js';
import { loadStates, saveStates } from './state-cache.js';

export function createConnection({ settings, storage, WebSocketImpl, fetch: fetchFn, now = Date.now, pageProtocol = 'http:', setTimer, clearTimer } = {}) {
  const listeners = new Set();
  const model = { status: 'unconfigured', states: [], rooms: {}, cachedAt: null, error: null };
  let link = null;

  const emit = () => listeners.forEach((l) => l({ ...model, controlsEnabled: model.status === 'connected' }));
  const set = (patch) => {
    Object.assign(model, patch);
    emit();
  };

  const showCache = () => {
    const cached = loadStates(storage);
    if (cached) set({ states: cached.states, rooms: cached.rooms ?? {}, cachedAt: cached.savedAt });
  };

  return {
    subscribe(fn) {
      listeners.add(fn);
      fn({ ...model, controlsEnabled: model.status === 'connected' });
      return () => listeners.delete(fn);
    },
    get snapshot() {
      return { ...model, controlsEnabled: model.status === 'connected' };
    },
    start() {
      link?.close();
      const { url, token } = settings();
      if (!url || !token) return set({ status: 'unconfigured', error: null });
      let base;
      try {
        base = normalizeUrl(url, pageProtocol);
      } catch (e) {
        showCache();
        return set({ status: 'offline', error: e.message });
      }
      showCache();
      link = connectWs({
        url: base,
        token,
        WebSocketImpl,
        setTimer,
        clearTimer,
        onStatus: (status) => {
          const errors = { 'auth-error': 'Home Assistant ha rechazado el token.', offline: 'Sin conexión con Home Assistant: se muestra el último estado conocido.' };
          set({ status, error: errors[status] ?? null });
        },
        onStates: (states) => {
          saveStates(states, now(), storage, model.rooms);
          set({ states, cachedAt: null });
          fetchRooms({ url: base, token, fetch: fetchFn }).then((rooms) => {
            if (!link) return;
            saveStates(model.states, now(), storage, rooms);
            set({ rooms });
          });
        },
        onChange: (id, st) => {
          const states = model.states.filter((s) => s.entity_id !== id);
          if (st) states.push(st);
          saveStates(states, now(), storage, model.rooms);
          set({ states });
        },
      });
    },
    stop() {
      link?.close();
      link = null;
    },
    /** Ejecuta un servicio de HA; con controles desactivados no hace nada. */
    async call(domain, service, data) {
      if (model.status !== 'connected') throw new HaError('network', 'Sin conexión: los controles están desactivados.');
      const { url, token } = settings();
      return callService({ url: normalizeUrl(url, pageProtocol), token, fetch: fetchFn }, domain, service, data);
    },
    refresh: async () => fetchStates({ url: normalizeUrl(settings().url, pageProtocol), token: settings().token, fetch: fetchFn }),
  };
}
