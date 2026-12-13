import test from 'node:test';
import assert from 'node:assert/strict';
import { buildDevices, groupByRoom, powerClimate, setBrightness, setColor, setColorTemp, setFan, setMode, setPower, setTarget, stepTarget, toDevice, toggle } from '../js/devices.js';

const light = (state, attributes = {}) => ({ entity_id: 'light.salon', state, attributes: { friendly_name: 'Luz salón', supported_color_modes: ['color_temp', 'rgb'], brightness: 128, color_temp_kelvin: 3000, rgb_color: [255, 200, 100], ...attributes } });
const ac = (state, attributes = {}) => ({ entity_id: 'climate.aire', state, attributes: { friendly_name: 'Aire', hvac_modes: ['off', 'cool', 'heat', 'fan_only'], fan_modes: ['auto', 'low', 'high'], fan_mode: 'auto', temperature: 24, current_temperature: 26, min_temp: 16, max_temp: 30, target_temp_step: 1, ...attributes } });
const heater = (state, attributes = {}) => ({ entity_id: 'climate.radiador', state, attributes: { friendly_name: 'Radiador', hvac_modes: ['off', 'heat'], temperature: 20, current_temperature: 18.5, min_temp: 5, max_temp: 28, ...attributes } });
const plug = (state) => ({ entity_id: 'switch.cafetera', state, attributes: { friendly_name: 'Cafetera' } });

test('luz: encendido, brillo en %, temperatura de color y color', () => {
  const d = toDevice(light('on'));
  assert.deepEqual([d.type, d.on, d.brightness, d.colorTemp, d.supportsColorTemp, d.supportsColor, d.dimmable], ['light', true, 50, 3000, true, true, true]);
  assert.deepEqual(d.rgb, [255, 200, 100]);
  const off = toDevice(light('off'));
  assert.equal(off.on, false);
});

test('luz: mired antiguo se convierte a kelvin y onoff no es regulable', () => {
  const d = toDevice({ entity_id: 'light.a', state: 'on', attributes: { supported_color_modes: ['onoff'], color_temp: 250 } });
  assert.equal(d.colorTemp, 4000);
  assert.equal(d.dimmable, false);
  assert.throws(() => setBrightness(d, 50));
});

test('luz: órdenes de encendido, brillo, temperatura y color', () => {
  const d = toDevice(light('on'));
  assert.deepEqual(setPower(d, false), { domain: 'light', service: 'turn_off', data: { entity_id: 'light.salon' } });
  assert.deepEqual(setBrightness(d, 70), { domain: 'light', service: 'turn_on', data: { entity_id: 'light.salon', brightness_pct: 70 } });
  assert.equal(setBrightness(d, 0).service, 'turn_off');
  assert.equal(setBrightness(d, 250).data.brightness_pct, 100);
  assert.equal(setColorTemp(d, 99999).data.color_temp_kelvin, 6500);
  assert.deepEqual(setColor(d, [300, 0, -5]).data.rgb_color, [255, 0, 0]);
  assert.equal(toggle(d).service, 'turn_off');
});

test('AC: modo, objetivo, ventilador y límites', () => {
  const d = toDevice(ac('cool'));
  assert.equal(d.type, 'ac');
  assert.deepEqual([d.on, d.mode, d.target, d.current, d.fan], [true, 'cool', 24, 26, 'auto']);
  assert.deepEqual(d.modes, ['cool', 'heat', 'fan_only']);
  assert.equal(setTarget(d, 40).data.temperature, 30);
  assert.equal(setTarget(d, 20.4).data.temperature, 20);
  assert.equal(stepTarget(d, 1).data.temperature, 25);
  assert.equal(stepTarget(d, -1).data.temperature, 23);
  assert.deepEqual(setMode(d, 'heat'), { domain: 'climate', service: 'set_hvac_mode', data: { entity_id: 'climate.aire', hvac_mode: 'heat' } });
  assert.throws(() => setMode(d, 'dry'));
  assert.equal(setFan(d, 'high').data.fan_mode, 'high');
  assert.throws(() => setFan(d, 'turbo'));
});

test('AC: apagado y encendido con el último modo soportado', () => {
  const off = toDevice(ac('off'));
  assert.equal(off.on, false);
  assert.equal(off.mode, null);
  assert.equal(powerClimate(off, true).data.hvac_mode, 'cool');
  assert.equal(powerClimate(toDevice(ac('cool')), false).data.hvac_mode, 'off');
  assert.equal(toggle(off).data.hvac_mode, 'cool');
});

test('calefacción: se distingue del AC, objetivo con paso 0,5', () => {
  const d = toDevice(heater('heat'));
  assert.equal(d.type, 'heating');
  assert.deepEqual([d.on, d.target, d.current, d.step], [true, 20, 18.5, 0.5]);
  assert.equal(stepTarget(d, 1).data.temperature, 20.5);
  assert.equal(setTarget(d, 3).data.temperature, 5);
  assert.equal(toDevice(heater('off')).on, false);
});

test('enchufe: encendido y órdenes', () => {
  const d = toDevice(plug('on'));
  assert.deepEqual([d.type, d.on], ['plug', true]);
  assert.deepEqual(setPower(d, false), { domain: 'switch', service: 'turn_off', data: { entity_id: 'switch.cafetera' } });
  assert.equal(toggle(toDevice(plug('off'))).service, 'turn_on');
});

test('no disponible y entidades no soportadas', () => {
  assert.equal(toDevice(light('unavailable')).available, false);
  assert.equal(toDevice(plug('unavailable')).on, false);
  assert.equal(toDevice(ac('unavailable')).on, false);
  assert.equal(toDevice({ entity_id: 'sensor.temp', state: '20', attributes: {} }), null);
});

test('buildDevices y groupByRoom: filtra, ordena y agrupa por estancia', () => {
  const states = [plug('on'), ac('cool'), light('on'), heater('off'), { entity_id: 'sensor.x', state: '1', attributes: {} }];
  const rooms = { 'light.salon': 'Salón', 'climate.aire': 'Salón', 'switch.cafetera': 'Cocina' };
  const devices = buildDevices(states, rooms);
  assert.equal(devices.length, 4);
  const groups = groupByRoom(devices);
  assert.deepEqual(groups.map((g) => g.room), ['Cocina', 'Salón', 'Sin estancia']);
  assert.deepEqual(groups[1].devices.map((d) => d.type), ['light', 'ac']);
});
