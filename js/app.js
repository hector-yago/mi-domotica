// Punto de entrada. Inicio y detalle de dispositivos llegan en tareas posteriores; de momento Ajustes y estado de conexión.
import { VERSION } from './version.js';
import { createConnection } from './connection.js';
import { loadSettings } from './settings.js';
import { renderSettings } from './ui-settings.js';

const app = document.getElementById('app');
const connection = createConnection({ settings: loadSettings, pageProtocol: location.protocol, WebSocketImpl: globalThis.WebSocket, fetch: globalThis.fetch.bind(globalThis) });

const root = document.createElement('main');
app.replaceChildren(root);
renderSettings(root, { connection, onSaved: () => connection.start() });
const foot = document.createElement('p');
foot.className = 'muted';
foot.textContent = `Mi Domótica · versión ${VERSION}`;
app.append(foot);
connection.start();

if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('sw.js').catch((err) => console.warn('No se pudo registrar el service worker:', err));
}
