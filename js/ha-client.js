// Cliente de Home Assistant (REST + WebSocket). Sin DOM; fetch, WebSocket y temporizadores se inyectan para poder probarlo.

export class HaError extends Error {
  constructor(code, message) {
    super(message);
    this.code = code; // 'url' | 'mixed' | 'auth' | 'network' | 'http'
  }
}

const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]']);

/** Valida la URL de HA: HTTPS obligatorio salvo localhost. Devuelve el origen sin barra final. */
export function normalizeUrl(input, pageProtocol = 'http:') {
  const raw = String(input ?? '').trim();
  if (!raw) throw new HaError('url', 'Escribe la dirección de Home Assistant.');
  let u;
  try {
    u = new URL(raw);
  } catch {
    throw new HaError('url', 'La dirección no es válida. Ejemplo: https://casa.example.org:8123');
  }
  if (u.protocol !== 'https:' && u.protocol !== 'http:') throw new HaError('url', 'La dirección debe empezar por https://');
  const local = LOCAL_HOSTS.has(u.hostname);
  if (u.protocol === 'http:' && !local) {
    throw new HaError('url', 'Usa HTTPS: fuera de localhost, Home Assistant debe ofrecer una dirección https://.');
  }
  if (u.protocol === 'http:' && pageProtocol === 'https:' && !local) {
    throw new HaError('mixed', 'La app está en HTTPS y el navegador bloquea direcciones http://.');
  }
  return u.origin + (u.pathname === '/' ? '' : u.pathname.replace(/\/+$/, ''));
}

const authHeaders = (token) => ({ Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' });

async function request(fetchFn, url, token, path, init = {}) {
  let res;
  try {
    res = await fetchFn(`${url}${path}`, { ...init, headers: authHeaders(token) });
  } catch {
    throw new HaError('network', 'No se pudo contactar con Home Assistant. Revisa la dirección y tu conexión.');
  }
  if (res.status === 401 || res.status === 403) throw new HaError('auth', 'Home Assistant ha rechazado el token. Crea uno nuevo en tu perfil de HA.');
  if (!res.ok) throw new HaError('http', `Home Assistant respondió con el error ${res.status}.`);
  return res.json();
}

/** Prueba la conexión: devuelve el mensaje de bienvenida de HA o lanza HaError. */
export async function testConnection({ url, token, fetch: fetchFn = globalThis.fetch }) {
  if (!token) throw new HaError('auth', 'Escribe el token de acceso.');
  const data = await request(fetchFn, url, token, '/api/');
  return { message: data.message ?? 'API en marcha.' };
}

export async function fetchStates({ url, token, fetch: fetchFn = globalThis.fetch }) {
  const list = await request(fetchFn, url, token, '/api/states');
  return Array.isArray(list) ? list : [];
}

export function callService({ url, token, fetch: fetchFn = globalThis.fetch }, domain, service, data = {}) {
  return request(fetchFn, url, token, `/api/services/${domain}/${service}`, { method: 'POST', body: JSON.stringify(data) });
}

const ROOMS_TEMPLATE = "{% set ns = namespace(m={}) %}{% for s in states.light | list + states.climate | list + states.switch | list %}{% set a = area_name(s.entity_id) %}{% if a %}{% set ns.m = dict(ns.m, **{s.entity_id: a}) %}{% endif %}{% endfor %}{{ ns.m | tojson }}";

/** Estancias (áreas de HA) de luces, climas y enchufes: mapa entity_id → nombre. Si HA no responde, mapa vacío. */
export async function fetchRooms({ url, token, fetch: fetchFn = globalThis.fetch }) {
  let res;
  try {
    res = await fetchFn(`${url}/api/template`, { method: 'POST', headers: authHeaders(token), body: JSON.stringify({ template: ROOMS_TEMPLATE }) });
    if (!res.ok) return {};
    const map = JSON.parse(await res.text());
    return map && typeof map === 'object' ? map : {};
  } catch {
    return {};
  }
}

export const wsUrl = (url) => url.replace(/^http/, 'ws') + '/api/websocket';

/**
 * Conexión WebSocket con reconexión exponencial. Estados: 'connecting' | 'connected' | 'offline' | 'auth-error'.
 * Devuelve { close }.
 */
export function connectWs({ url, token, WebSocketImpl = globalThis.WebSocket, setTimer = setTimeout, clearTimer = clearTimeout, onStatus, onStates, onChange }) {
  let ws;
  let closed = false;
  let attempt = 0;
  let timer;
  const states = new Map();

  const open = () => {
    onStatus('connecting');
    try {
      ws = new WebSocketImpl(wsUrl(url));
    } catch {
      return retry();
    }
    const sock = ws;
    ws.onmessage = (ev) => {
      let msg;
      try {
        msg = JSON.parse(ev.data);
      } catch {
        return;
      }
      if (msg.type === 'auth_required') sock.send(JSON.stringify({ type: 'auth', access_token: token }));
      else if (msg.type === 'auth_invalid') {
        closed = true;
        onStatus('auth-error');
        sock.close();
      } else if (msg.type === 'auth_ok') {
        attempt = 0;
        sock.send(JSON.stringify({ id: 1, type: 'subscribe_events', event_type: 'state_changed' }));
        sock.send(JSON.stringify({ id: 2, type: 'get_states' }));
      } else if (msg.type === 'result' && msg.id === 2 && msg.success) {
        states.clear();
        for (const s of msg.result) states.set(s.entity_id, s);
        onStatus('connected');
        onStates([...states.values()]);
      } else if (msg.type === 'event' && msg.event?.event_type === 'state_changed') {
        const { entity_id, new_state } = msg.event.data;
        if (new_state) states.set(entity_id, new_state);
        else states.delete(entity_id);
        onChange?.(entity_id, new_state ?? null);
      }
    };
    // Algunos motores (Node) no emiten `close` si falla la conexión: `error` y `close` comparten la misma reconexión.
    const lost = () => {
      if (closed || ws !== sock) return;
      ws = null;
      retry();
    };
    ws.onclose = lost;
    ws.onerror = lost;
  };

  const retry = () => {
    onStatus('offline');
    const delay = Math.min(30000, 1000 * 2 ** attempt++);
    timer = setTimer(open, delay);
  };

  open();
  return {
    close() {
      closed = true;
      clearTimer(timer);
      try {
        ws?.close();
      } catch {
        /* ya cerrado */
      }
    },
  };
}
