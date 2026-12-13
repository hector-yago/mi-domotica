// Utilidades de interfaz: escapado, iconos (catálogo templates/icons.json) y textos.
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

const PATHS = {
  lightbulb: '<path d="M15 14c.2-1 .7-1.7 1.5-2.5 1-.9 1.5-2.2 1.5-3.5A6 6 0 0 0 6 8c0 1 .2 2.2 1.5 3.5.7.7 1.3 1.5 1.5 2.5"/><path d="M9 18h6"/><path d="M10 22h4"/>',
  zap: '<path d="M13 2 3 14h9l-1 8 10-12h-9z"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"/>',
  refresh: '<path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8"/><path d="M21 3v5h-5"/><path d="M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16"/><path d="M8 16H3v5"/>',
  star: '<polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/>',
  left: '<path d="m15 18-6-6 6-6"/>',
  sliders: '<path d="M20 7h-9"/><path d="M14 17H5"/><circle cx="17" cy="17" r="3"/><circle cx="7" cy="7" r="3"/>',
  plus: '<path d="M5 12h14"/><path d="M12 5v14"/>',
  minus: '<path d="M5 12h14"/>',
  home: '<path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/>',
};
export const TYPE_ICON = { light: 'lightbulb', plug: 'zap', heating: 'sun', ac: 'refresh' };
export const TYPE_LABEL = { light: 'Luz', plug: 'Enchufe', heating: 'Calefacción', ac: 'Aire acondicionado' };
export const MODE_LABEL = { cool: 'Frío', heat: 'Calor', heat_cool: 'Auto frío/calor', auto: 'Automático', dry: 'Deshumidificar', fan_only: 'Solo ventilador' };
export const FAN_LABEL = { auto: 'Automático', low: 'Baja', medium: 'Media', high: 'Alta', quiet: 'Silencioso', on: 'Encendido', off: 'Apagado' };

export function icon(name, extra = '') {
  return `<svg class="ico ${extra}" viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${PATHS[name]}</svg>`;
}

export const fmtTemp = (n) => (n === null || n === undefined ? '—' : `${String(n).replace('.', ',')} °C`);

/** Resumen corto del estado para la tarjeta. */
export function summary(d) {
  if (!d.available) return 'No disponible';
  if (!d.on) return 'Apagado';
  if (d.type === 'light') return d.brightness === null ? 'Encendida' : `${d.brightness} %`;
  if (d.type === 'ac' || d.type === 'heating') return `${MODE_LABEL[d.mode] ?? 'Encendido'} · objetivo ${fmtTemp(d.target)}`;
  return 'Encendido';
}

export const rgbToHex = (rgb) => '#' + (rgb ?? [255, 255, 255]).map((c) => Math.round(c).toString(16).padStart(2, '0')).join('');
export const hexToRgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
