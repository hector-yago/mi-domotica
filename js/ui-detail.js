// Detalle de un dispositivo: controles según su tipo. Con la conexión caída, los controles quedan desactivados.
import { buildDevices } from './devices.js';
import { esc, FAN_LABEL, fmtTemp, hexToRgb, icon, MODE_LABEL, rgbToHex, summary, TYPE_ICON, TYPE_LABEL } from './ui-common.js';

function controls(d, dis) {
  const power = `<button class="power ${d.on ? 'on' : ''}" data-act="power" role="switch" aria-checked="${d.on}" ${dis}>${d.on ? 'Encendido' : 'Apagado'}</button>`;
  if (d.type === 'light') {
    return `${power}
      ${d.dimmable ? `<label>Brillo: <output id="bri-out">${d.brightness ?? 0} %</output><input type="range" min="0" max="100" step="1" value="${d.brightness ?? 0}" data-act="brightness" aria-label="Brillo" ${dis} /></label>` : ''}
      ${d.supportsColorTemp ? `<label>Temperatura de color: <output id="ct-out">${d.colorTemp ?? d.minKelvin} K</output><input type="range" min="${d.minKelvin}" max="${d.maxKelvin}" step="100" value="${d.colorTemp ?? d.minKelvin}" data-act="colortemp" aria-label="Temperatura de color" ${dis} /></label>` : ''}
      ${d.supportsColor ? `<label>Color <input type="color" value="${rgbToHex(d.rgb)}" data-act="color" aria-label="Color" ${dis} /></label>` : ''}`;
  }
  if (d.type === 'ac' || d.type === 'heating') {
    const modes = d.modes.length > 1 ? `<label>Modo <select data-act="mode" ${dis}>${d.modes.map((m) => `<option value="${esc(m)}" ${m === d.mode ? 'selected' : ''}>${esc(MODE_LABEL[m] ?? m)}</option>`).join('')}</select></label>` : '';
    const fans = d.fanModes.length ? `<label>Ventilador <select data-act="fan" ${dis}>${d.fanModes.map((f) => `<option value="${esc(f)}" ${f === d.fan ? 'selected' : ''}>${esc(FAN_LABEL[f] ?? f)}</option>`).join('')}</select></label>` : '';
    return `${power}
      <div class="temp" role="group" aria-label="Temperatura objetivo">
        <button class="round" data-act="down" aria-label="Bajar temperatura" ${dis}>${icon('minus')}</button>
        <div class="temp-val"><strong id="target">${fmtTemp(d.target)}</strong><span class="muted">Ahora: ${fmtTemp(d.current)}</span></div>
        <button class="round" data-act="up" aria-label="Subir temperatura" ${dis}>${icon('plus')}</button>
      </div>${modes}${fans}`;
  }
  return power;
}

export function renderDetail(root, state, id, favs, onAction) {
  const d = buildDevices(state.states, state.rooms).find((x) => x.id === id);
  if (!d) {
    root.innerHTML = `<header class="bar"><a class="btn icon-btn" href="#/" aria-label="Volver">${icon('left')}</a><h1>Dispositivo</h1></header><div class="card empty"><p>No se encuentra este dispositivo.</p></div>`;
    return;
  }
  const dis = !state.controlsEnabled || !d.available ? 'disabled' : '';
  const fav = favs.includes(d.id);
  const warn = !state.controlsEnabled ? `<p class="warn" role="alert">${esc(state.error ?? 'Sin conexión.')} Los controles están desactivados.</p>` : !d.available ? '<p class="warn" role="alert">Este dispositivo no está disponible.</p>' : '';
  root.innerHTML = `<header class="bar">
      <a class="btn icon-btn" href="#/" aria-label="Volver">${icon('left')}</a>
      <h1>${esc(d.name)}</h1>
      <button class="btn icon-btn ${fav ? 'fav-on' : ''}" data-act="fav" aria-pressed="${fav}" aria-label="${fav ? 'Quitar de favoritos' : 'Añadir a favoritos'}">${icon('star')}</button>
    </header>
    <div class="card detail"><p class="muted">${icon(TYPE_ICON[d.type])} ${esc(TYPE_LABEL[d.type])} · ${esc(d.room)} · ${esc(summary(d))}</p>${warn}${controls(d, dis)}</div>`;
  const send = (act, value) => onAction({ id: d.id, act, value });
  root.onclick = (ev) => {
    const b = ev.target.closest('button[data-act]');
    if (b && !b.disabled) send(b.dataset.act);
  };
  root.oninput = (ev) => {
    const t = ev.target;
    if (t.dataset.act === 'brightness') root.querySelector('#bri-out').textContent = `${t.value} %`;
    if (t.dataset.act === 'colortemp') root.querySelector('#ct-out').textContent = `${t.value} K`;
  };
  root.onchange = (ev) => {
    const t = ev.target;
    if (!t.dataset.act) return;
    const v = t.dataset.act === 'color' ? hexToRgb(t.value) : t.type === 'range' ? Number(t.value) : t.value;
    send(t.dataset.act, v);
  };
}
