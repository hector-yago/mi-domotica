// Punto de entrada: enrutado por hash (#/ Inicio, #/d/<id> detalle, #/ajustes) y acciones sobre dispositivos.
import { VERSION } from './version.js';
import { createConnection } from './connection.js';
import { buildDevices, powerClimate, setBrightness, setColor, setColorTemp, setFan, setMode, setPower, stepTarget, toggle } from './devices.js';
import { loadFavorites, toggleFavorite } from './favorites.js';
import { loadSettings } from './settings.js';
import { renderDetail } from './ui-detail.js';
import { renderHome } from './ui-home.js';
import { renderSettings } from './ui-settings.js';

const app = document.getElementById('app');
const root = document.createElement('main');
const foot = document.createElement('p');
foot.className = 'muted foot';
foot.textContent = `Mi Domótica · versión ${VERSION}`;
app.replaceChildren(root, foot);

const connection = createConnection({ settings: loadSettings, pageProtocol: location.protocol, WebSocketImpl: globalThis.WebSocket, fetch: globalThis.fetch.bind(globalThis) });
let favs = loadFavorites();
let unsubscribe = null;
let notice = null;
// Objetivo pedido y aún no reflejado por HA: toques rápidos en +/− se acumulan en lugar de partir del valor antiguo.
const pendingTarget = new Map();
const stepFromPending = (d, steps) => {
  const p = pendingTarget.get(d.id);
  const order = stepTarget(p && Date.now() - p.at < 2000 ? { ...d, target: p.value } : d, steps);
  pendingTarget.set(d.id, { value: order.data.temperature, at: Date.now() });
  return order;
};

const route = () => {
  const h = decodeURIComponent(location.hash || '#/');
  if (h.startsWith('#/ajustes')) return { name: 'settings' };
  if (h.startsWith('#/d/')) return { name: 'detail', id: h.slice(4) };
  return { name: 'home' };
};

async function run(order) {
  try {
    await connection.call(order.domain, order.service, order.data);
    notice = null;
  } catch (e) {
    notice = e.message;
    draw();
  }
}

function act({ toggle: id, id: did, act: a, value }) {
  const d = buildDevices(connection.snapshot.states, connection.snapshot.rooms).find((x) => x.id === (id ?? did));
  if (!d) return;
  if (id) return run(toggle(d));
  const orders = {
    power: () => (d.type === 'ac' || d.type === 'heating' ? powerClimate(d, !d.on) : setPower(d, !d.on)),
    brightness: () => setBrightness(d, value),
    colortemp: () => setColorTemp(d, value),
    color: () => setColor(d, value),
    up: () => stepFromPending(d, 1),
    down: () => stepFromPending(d, -1),
    mode: () => setMode(d, value),
    fan: () => setFan(d, value),
  };
  if (a === 'fav') {
    favs = toggleFavorite(d.id);
    return draw();
  }
  try {
    return run(orders[a]());
  } catch (e) {
    notice = e.message;
    draw();
  }
}

function draw() {
  const r = route();
  const st = connection.snapshot;
  // No repintar el detalle mientras se arrastra un control: perdería el foco.
  if (r.name === 'detail' && root.contains(document.activeElement) && /^(range|color)$/.test(document.activeElement.type ?? '') && !notice) return;
  if (r.name === 'settings') return;
  if (r.name === 'detail') renderDetail(root, st, r.id, favs, act);
  else renderHome(root, st, favs, act);
  if (notice) root.insertAdjacentHTML('afterbegin', `<p class="warn" role="alert"></p>`), (root.querySelector('p.warn').textContent = notice);
}

function show() {
  unsubscribe?.();
  unsubscribe = null;
  notice = null;
  if (route().name === 'settings') {
    root.innerHTML = '<a class="btn" href="#/">← Volver</a><div id="settings"></div>';
    unsubscribe = renderSettings(root.querySelector('#settings'), { connection, onSaved: () => connection.start() });
  } else {
    unsubscribe = connection.subscribe(draw);
  }
}

window.addEventListener('hashchange', show);
show();
connection.start();

if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('sw.js').catch((err) => console.warn('No se pudo registrar el service worker:', err));
}
