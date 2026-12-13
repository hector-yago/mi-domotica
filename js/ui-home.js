// Pantalla Inicio: tarjetas agrupadas por estancia (favoritos primero) y estado de conexión.
import { buildDevices, groupByRoom } from './devices.js';
import { esc, icon, summary, TYPE_ICON } from './ui-common.js';

function card(d, favs, enabled) {
  const dis = !enabled || !d.available ? 'disabled' : '';
  return `<li class="dev ${d.on ? 'on' : ''} ${d.available ? '' : 'na'}">
    <button class="dev-main" data-open="${esc(d.id)}" aria-label="Abrir ${esc(d.name)}">
      ${icon(TYPE_ICON[d.type], 'dev-ico')}
      <span class="dev-name">${esc(d.name)}</span>
      <span class="dev-sum">${esc(summary(d))}</span>
    </button>
    <button class="dev-toggle" data-toggle="${esc(d.id)}" role="switch" aria-checked="${d.on}" aria-label="${esc(d.name)}: ${d.on ? 'apagar' : 'encender'}" ${dis}><span class="knob"></span></button>
    ${favs.includes(d.id) ? `<span class="fav" title="Favorito">${icon('star')}<span class="sr">Favorito</span></span>` : ''}
  </li>`;
}

export function renderHome(root, state, favs, onAction) {
  const devices = buildDevices(state.states, state.rooms);
  let body;
  if (state.status === 'unconfigured') {
    body = `<div class="card empty"><p>Conecta tu Home Assistant para ver y controlar tus dispositivos.</p><a class="btn primary" href="#/ajustes">Ir a Ajustes</a></div>`;
  } else if (!devices.length) {
    body = `<div class="card empty"><p>${state.status === 'connecting' ? 'Cargando dispositivos…' : 'No hay luces, climas ni enchufes que mostrar.'}</p></div>`;
  } else {
    const favDevices = devices.filter((d) => favs.includes(d.id));
    const groups = [...(favDevices.length ? [{ room: 'Favoritos', devices: favDevices }] : []), ...groupByRoom(devices)];
    body = groups.map((g) => `<section class="room" aria-labelledby="r-${esc(g.room)}"><h2 id="r-${esc(g.room)}">${esc(g.room)}</h2><ul class="grid">${g.devices.map((d) => card(d, favs, state.controlsEnabled)).join('')}</ul></section>`).join('');
  }
  const banner = state.status === 'offline' || state.status === 'auth-error' ? `<p class="warn" role="alert">${esc(state.error ?? '')}${state.cachedAt ? ` Último estado: ${new Date(state.cachedAt).toLocaleString('es-ES')}.` : ''}</p>` : '';
  root.innerHTML = `<header class="bar"><h1>Mi Domótica</h1><a class="btn icon-btn" href="#/ajustes" aria-label="Ajustes">${icon('sliders')}</a></header>${banner}${body}`;
  root.onclick = (ev) => {
    const open = ev.target.closest('[data-open]');
    const tog = ev.target.closest('[data-toggle]');
    if (open) location.hash = `#/d/${encodeURIComponent(open.dataset.open)}`;
    else if (tog && !tog.disabled) onAction({ toggle: tog.dataset.toggle });
  };
}
