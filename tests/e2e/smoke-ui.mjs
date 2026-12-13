// Comprobación manual de la UI: node tests/e2e/smoke-ui.mjs [carpeta-capturas]
import { startMockHa } from '../mock-ha.mjs';
import { launchBrowser, startApp } from './browser.mjs';
import { mkdirSync } from 'node:fs';

const out = process.argv[2];
if (out) mkdirSync(out, { recursive: true });
const states = [
  { entity_id: 'light.salon', state: 'on', attributes: { friendly_name: 'Luz salón', supported_color_modes: ['color_temp', 'rgb'], brightness: 128, color_temp_kelvin: 3000, min_color_temp_kelvin: 2000, max_color_temp_kelvin: 6500, rgb_color: [255, 200, 100] } },
  { entity_id: 'climate.aire', state: 'cool', attributes: { friendly_name: 'Aire salón', hvac_modes: ['off', 'cool', 'heat'], fan_modes: ['auto', 'low', 'high'], fan_mode: 'auto', temperature: 24, current_temperature: 26, min_temp: 16, max_temp: 30, target_temp_step: 1 } },
  { entity_id: 'climate.radiador', state: 'off', attributes: { friendly_name: 'Radiador', hvac_modes: ['off', 'heat'], temperature: 20, current_temperature: 18.5, min_temp: 5, max_temp: 28 } },
  { entity_id: 'switch.cafetera', state: 'off', attributes: { friendly_name: 'Cafetera' } },
];
const ha = await startMockHa({ states, rooms: { 'light.salon': 'Salón', 'climate.aire': 'Salón', 'climate.radiador': 'Dormitorio', 'switch.cafetera': 'Cocina' } });
const app = await startApp(8199);
const browser = await launchBrowser();
try {
  for (const [name, size] of [['iphone', { width: 390, height: 844 }], ['ipad', { width: 820, height: 1180 }]]) {
    const page = await browser.newPage(size);
    await page.goto(app.url);
    await page.eval(`localStorage.setItem('md-settings', JSON.stringify({ url: ${JSON.stringify(ha.url)}, token: ${JSON.stringify(ha.token)} }))`);
    await page.goto(app.url);
    await page.waitFor(`document.querySelectorAll('.dev').length === 4`);
    console.log(name, 'tarjetas:', await page.eval(`document.querySelectorAll('.dev').length`), 'columnas:', await page.eval(`getComputedStyle(document.querySelector('.grid')).gridTemplateColumns.split(' ').length`), 'overflowX:', await page.overflowX());
    if (out) await page.screenshot(`${out}/${name}-inicio.png`);
    await page.click('[data-toggle="switch.cafetera"]');
    await page.waitFor(`document.querySelector('[data-toggle="switch.cafetera"]').getAttribute('aria-checked') === 'true'`);
    console.log(name, 'enchufe encendido OK');
    await page.click('[data-open="climate.aire"]');
    await page.waitFor(`document.querySelector('#target')`);
    await page.click('[data-act="up"]');
    await page.waitFor(`document.querySelector('#target').textContent.includes('25')`);
    console.log(name, 'AC objetivo 25 OK');
    if (out) await page.screenshot(`${out}/${name}-detalle-ac.png`);
    await page.eval(`location.hash = '#/d/light.salon'`);
    await page.waitFor(`document.querySelector('[data-act=brightness]')`);
    await page.setValue('[data-act=brightness]', 80);
    await page.waitFor(`document.querySelector('#bri-out').textContent.includes('80')`);
    console.log(name, 'brillo 80 OK', JSON.stringify(ha.calls.at(-1)));
    if (out) await page.screenshot(`${out}/${name}-detalle-luz.png`);
    await page.close();
  }
} finally {
  await browser.close();
  app.stop();
  await ha.stop();
}
