// Pantalla Ajustes: URL y token de Home Assistant (solo en este dispositivo), prueba de conexión y estado.
import { HaError, normalizeUrl, testConnection } from './ha-client.js';
import { clearSettings, loadSettings, requestPersistence, saveSettings } from './settings.js';

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

const STATUS_TEXT = {
  unconfigured: 'Sin configurar',
  connecting: 'Conectando…',
  connected: 'Conectado',
  offline: 'Sin conexión',
  'auth-error': 'Token rechazado',
};

export function renderSettings(root, { connection, onSaved, pageProtocol = location.protocol }) {
  const cur = loadSettings();
  const render = (state) => {
    root.querySelector('#status').textContent = `${STATUS_TEXT[state.status]}${state.states.length ? ` · ${state.states.length} entidades` : ''}`;
    const info = root.querySelector('#info');
    info.textContent = state.error ?? '';
    info.hidden = !state.error;
  };
  root.innerHTML = `
    <h1>Ajustes</h1>
    <form class="card" id="form" autocomplete="off">
      <p class="muted">La dirección y el token se guardan solo en este dispositivo.</p>
      <label>Dirección de Home Assistant
        <input id="url" type="url" inputmode="url" placeholder="https://casa.example.org:8123" value="${esc(cur.url)}" required />
      </label>
      <label>Token de acceso de larga duración
        <input id="token" type="password" autocomplete="off" autocapitalize="off" spellcheck="false" value="${esc(cur.token)}" required />
      </label>
      <p class="hint muted">HTTPS es obligatorio salvo en localhost. Como esta app se sirve por HTTPS, en casa también necesitas una dirección <b>https://</b> de Home Assistant (el navegador bloquea contenido http://).</p>
      <div class="row">
        <button type="button" id="test">Probar conexión</button>
        <button type="submit" class="primary">Guardar</button>
        <button type="button" id="forget" class="danger">Borrar datos</button>
      </div>
      <p id="result" role="status"></p>
    </form>
    <div class="card">
      <p><b>Estado:</b> <span id="status"></span></p>
      <p id="info" class="warn" hidden></p>
      <p><b>Almacenamiento:</b> <span id="persist">comprobando…</span></p>
    </div>`;
  const $ = (id) => root.querySelector(id);
  const result = (text, ok) => {
    $('#result').textContent = text;
    $('#result').className = ok ? 'ok' : 'error';
  };
  const read = () => ({ url: $('#url').value.trim(), token: $('#token').value.trim() });

  $('#test').onclick = async () => {
    try {
      const { url, token } = read();
      result('Probando…', true);
      const out = await testConnection({ url: normalizeUrl(url, pageProtocol), token });
      result(`Conexión correcta: ${out.message}`, true);
    } catch (e) {
      result(e instanceof HaError ? e.message : 'Error inesperado al probar la conexión.', false);
    }
  };
  $('#form').onsubmit = (ev) => {
    ev.preventDefault();
    try {
      const s = read();
      s.url = normalizeUrl(s.url, pageProtocol);
      saveSettings(s);
      result('Ajustes guardados.', true);
      onSaved?.();
    } catch (e) {
      result(e instanceof HaError ? e.message : 'No se pudieron guardar los ajustes.', false);
    }
  };
  $('#forget').onclick = () => {
    clearSettings();
    $('#url').value = '';
    $('#token').value = '';
    result('Datos borrados de este dispositivo.', true);
    onSaved?.();
  };
  requestPersistence().then((p) => {
    $('#persist').textContent = { persistente: 'persistente', 'no-persistente': 'no persistente (instala la app en la pantalla de inicio)', 'no-disponible': 'no disponible' }[p];
  });
  return connection.subscribe(render);
}
