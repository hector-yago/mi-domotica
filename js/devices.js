// Modelo de dispositivos (puro: sin DOM, reloj ni red). Convierte entidades de Home Assistant en dispositivos
// (luz, aire acondicionado, calefacción, enchufe) y construye las llamadas a servicios para controlarlos.

export const TYPES = ['light', 'ac', 'heating', 'plug'];
const NO_ROOM = 'Sin estancia';

const clamp = (n, min, max) => Math.min(max, Math.max(min, n));
const num = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const domainOf = (id) => String(id).split('.')[0];
const isUnavailable = (state) => state === 'unavailable' || state === 'unknown';

function base(entity, type, rooms) {
  const attrs = entity.attributes ?? {};
  return {
    id: entity.entity_id,
    type,
    name: attrs.friendly_name ?? entity.entity_id,
    room: rooms?.[entity.entity_id] ?? NO_ROOM,
    available: !isUnavailable(entity.state),
  };
}

function mapLight(entity, rooms) {
  const a = entity.attributes ?? {};
  const modes = Array.isArray(a.supported_color_modes) ? a.supported_color_modes : [];
  const colorModes = ['hs', 'rgb', 'rgbw', 'rgbww', 'xy'];
  const kelvin = num(a.color_temp_kelvin) ?? (num(a.color_temp) ? Math.round(1_000_000 / a.color_temp) : null);
  const bri = num(a.brightness);
  return {
    ...base(entity, 'light', rooms),
    on: entity.state === 'on',
    dimmable: modes.some((m) => m !== 'onoff'),
    brightness: bri === null ? null : Math.round((clamp(bri, 0, 255) / 255) * 100),
    supportsColorTemp: modes.includes('color_temp'),
    colorTemp: kelvin,
    minKelvin: num(a.min_color_temp_kelvin) ?? 2000,
    maxKelvin: num(a.max_color_temp_kelvin) ?? 6500,
    supportsColor: modes.some((m) => colorModes.includes(m)),
    rgb: Array.isArray(a.rgb_color) ? a.rgb_color : null,
  };
}

function mapClimate(entity, rooms) {
  const a = entity.attributes ?? {};
  const modes = Array.isArray(a.hvac_modes) ? a.hvac_modes : [];
  const cools = modes.includes('cool') || modes.includes('heat_cool') || modes.includes('auto');
  const isAc = cools || Array.isArray(a.fan_modes);
  const type = isAc && modes.some((m) => m !== 'off' && m !== 'heat') ? 'ac' : 'heating';
  return {
    ...base(entity, type, rooms),
    on: entity.state !== 'off' && !isUnavailable(entity.state),
    mode: entity.state === 'off' || isUnavailable(entity.state) ? null : entity.state,
    modes: modes.filter((m) => m !== 'off'),
    target: num(a.temperature),
    current: num(a.current_temperature),
    minTemp: num(a.min_temp) ?? 7,
    maxTemp: num(a.max_temp) ?? 35,
    step: num(a.target_temp_step) ?? num(a.target_temperature_step) ?? 0.5,
    fan: typeof a.fan_mode === 'string' ? a.fan_mode : null,
    fanModes: Array.isArray(a.fan_modes) ? a.fan_modes : [],
  };
}

/** Convierte una entidad de HA en dispositivo, o null si no es de un tipo soportado. */
export function toDevice(entity, rooms) {
  switch (domainOf(entity.entity_id)) {
    case 'light':
      return mapLight(entity, rooms);
    case 'climate':
      return mapClimate(entity, rooms);
    case 'switch':
      return { ...base(entity, 'plug', rooms), on: entity.state === 'on' };
    default:
      return null;
  }
}

/** `rooms` es un mapa entity_id → nombre de estancia. Orden: estancia, tipo y nombre. */
export function buildDevices(states, rooms) {
  return states
    .map((s) => toDevice(s, rooms))
    .filter(Boolean)
    .sort((x, y) => x.room.localeCompare(y.room, 'es') || TYPES.indexOf(x.type) - TYPES.indexOf(y.type) || x.name.localeCompare(y.name, 'es'));
}

export function groupByRoom(devices) {
  const groups = new Map();
  for (const d of devices) groups.set(d.room, [...(groups.get(d.room) ?? []), d]);
  return [...groups].map(([room, items]) => ({ room, devices: items }));
}

// ---- Órdenes: devuelven { domain, service, data } para `connection.call(domain, service, data)` ----

const call = (domain, service, data) => ({ domain, service, data });

export function setPower(device, on) {
  const domain = domainOf(device.id);
  return call(domain, on ? 'turn_on' : 'turn_off', { entity_id: device.id });
}

export function setBrightness(device, percent) {
  if (device.type !== 'light' || !device.dimmable) throw new Error('Esta luz no admite brillo.');
  const pct = Math.round(clamp(percent, 0, 100));
  return pct === 0 ? setPower(device, false) : call('light', 'turn_on', { entity_id: device.id, brightness_pct: pct });
}

export function setColorTemp(device, kelvin) {
  if (!device.supportsColorTemp) throw new Error('Esta luz no admite temperatura de color.');
  return call('light', 'turn_on', { entity_id: device.id, color_temp_kelvin: Math.round(clamp(kelvin, device.minKelvin, device.maxKelvin)) });
}

export function setColor(device, rgb) {
  if (!device.supportsColor) throw new Error('Esta luz no admite color.');
  return call('light', 'turn_on', { entity_id: device.id, rgb_color: rgb.map((c) => Math.round(clamp(c, 0, 255))) });
}

const snap = (value, d) => {
  const stepped = Math.round((value - d.minTemp) / d.step) * d.step + d.minTemp;
  return Number(clamp(stepped, d.minTemp, d.maxTemp).toFixed(2));
};

export function setTarget(device, temp) {
  if (device.type !== 'ac' && device.type !== 'heating') throw new Error('Este dispositivo no tiene temperatura objetivo.');
  return call('climate', 'set_temperature', { entity_id: device.id, temperature: snap(temp, device) });
}

/** Sube o baja el objetivo un número de pasos (+1 / −1). Sin objetivo, parte de la temperatura actual o del mínimo. */
export function stepTarget(device, steps) {
  const start = device.target ?? device.current ?? device.minTemp;
  return setTarget(device, start + steps * device.step);
}

export function setMode(device, mode) {
  if (!device.modes.includes(mode)) throw new Error(`Modo no soportado: ${mode}`);
  return call('climate', 'set_hvac_mode', { entity_id: device.id, hvac_mode: mode });
}

export function setFan(device, fan) {
  if (!device.fanModes.includes(fan)) throw new Error(`Velocidad de ventilador no soportada: ${fan}`);
  return call('climate', 'set_fan_mode', { entity_id: device.id, fan_mode: fan });
}

/** Encender un clima: con modo conocido lo fija; si no, usa el primero soportado (los climas de HA se encienden con un modo). */
export function powerClimate(device, on) {
  if (!on) return call('climate', 'set_hvac_mode', { entity_id: device.id, hvac_mode: 'off' });
  const mode = device.mode ?? device.modes[0];
  return mode ? call('climate', 'set_hvac_mode', { entity_id: device.id, hvac_mode: mode }) : call('climate', 'turn_on', { entity_id: device.id });
}

/** Alternar encendido según el tipo. */
export function toggle(device) {
  return device.type === 'ac' || device.type === 'heating' ? powerClimate(device, !device.on) : setPower(device, !device.on);
}
