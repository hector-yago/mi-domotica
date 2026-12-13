// E2E sin dependencias: Edge/Chrome sin cabeza (CDP) contra serve.mjs y un Home Assistant simulado.
// Uso: node tests/e2e/e2e.mjs [--shots=carpeta]
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { startMockHa } from '../mock-ha.mjs';
import { launchBrowser, startApp } from './browser.mjs';

const shots = process.argv.find((a) => a.startsWith('--shots='))?.slice(8);
if (shots) mkdirSync(shots, { recursive: true });

const states = () => [
  { entity_id: 'light.salon', state: 'on', attributes: { friendly_name: 'Luz salón', supported_color_modes: ['color_temp', 'rgb'], brightness: 128, color_temp_kelvin: 3000, min_color_temp_kelvin: 2000, max_color_temp_kelvin: 6500, rgb_color: [255, 200, 100] } },
  { entity_id: 'climate.aire', state: 'cool', attributes: { friendly_name: 'Aire salón', hvac_modes: ['off', 'cool', 'heat'], fan_modes: ['auto', 'low', 'high'], fan_mode: 'auto', temperature: 24, current_temperature: 26, min_temp: 16, max_temp: 30, target_temp_step: 1 } },
  { entity_id: 'climate.radiador', state: 'off', attributes: { friendly_name: 'Radiador', hvac_modes: ['off', 'heat'], temperature: 20, current_temperature: 18.5, min_temp: 5, max_temp: 28 } },
  { entity_id: 'switch.cafetera', state: 'off', attributes: { friendly_name: 'Cafetera' } },
];
const rooms = { 'light.salon': 'Salón', 'climate.aire': 'Salón', 'climate.radiador': 'Dormitorio', 'switch.cafetera': 'Cocina' };

const app = await startApp(8199);
const browser = await launchBrowser();
const results = [];
let failed = 0;

async function scenario(name, fn, opts) {
  const ha = await startMockHa({ states: states(), rooms });
  const page = await browser.newPage(opts);
  try {
    await page.goto(app.url);
    await page.eval('localStorage.clear()');
    await fn({ page, ha });
    results.push(`ok   ${name}`);
  } catch (e) {
    failed++;
    results.push(`FAIL ${name}\n     ${e.message}`);
    if (shots) await page.screenshot(`${shots}/fallo-${name.replace(/\W+/g, '-')}.png`).catch(() => {});
  } finally {
    await page.close();
    await ha.stop();
  }
}

const configure = async (page, ha) => {
  await page.eval(`localStorage.setItem('md-settings', JSON.stringify({ url: ${JSON.stringify(ha.url)}, token: ${JSON.stringify(ha.token)} }))`);
  await page.goto(app.url);
  await page.waitFor(`document.querySelectorAll('.dev').length === 4`);
};
const open = async (page, id) => {
  await page.eval(`location.hash = '#/d/${id}'`);
  await page.waitFor(`document.querySelector('.detail')`);
};
const lastCall = (ha) => ha.calls.at(-1);
const waitCall = async (ha, n) => {
  const t = Date.now();
  while (ha.calls.length < n) {
    if (Date.now() - t > 5000) throw new Error('El servidor no recibió la orden');
    await new Promise((r) => setTimeout(r, 30));
  }
};

await scenario('sin configurar: invita a ir a Ajustes', async ({ page }) => {
  await page.waitFor(`document.querySelector('.empty a[href="#/ajustes"]')`);
});

await scenario('ajustes: valida HTTPS, token erróneo y conexión correcta', async ({ page, ha }) => {
  await page.eval(`location.hash = '#/ajustes'`);
  await page.waitFor(`document.querySelector('#url')`);
  await page.setValue('#url', 'http://192.168.1.50:8123');
  await page.setValue('#token', 'x');
  await page.click('#test');
  await page.waitFor(`document.querySelector('#result').textContent.includes('HTTPS')`);
  await page.setValue('#url', ha.url);
  await page.setValue('#token', 'token-malo');
  await page.click('#test');
  await page.waitFor(`document.querySelector('#result').textContent.includes('rechazado')`);
  await page.setValue('#token', ha.token);
  await page.click('#test');
  await page.waitFor(`document.querySelector('#result').textContent.includes('Conexión correcta')`);
  await page.eval(`document.querySelector('#form').requestSubmit()`);
  await page.waitFor(`document.querySelector('#status').textContent.startsWith('Conectado')`);
  assert.match(await page.text('#persist'), /persistente|disponible/);
  assert.equal(await page.eval(`JSON.parse(localStorage.getItem('md-settings')).token`), ha.token);
});

await scenario('inicio: tarjetas por estancia y favoritos', async ({ page, ha }) => {
  await configure(page, ha);
  assert.deepEqual(await page.eval(`[...document.querySelectorAll('.room h2')].map((h) => h.textContent)`), ['Cocina', 'Dormitorio', 'Salón']);
  await open(page, 'switch.cafetera');
  await page.click('[data-act=fav]');
  await page.waitFor(`document.querySelector('[data-act=fav]').getAttribute('aria-pressed') === 'true'`);
  await page.eval(`location.hash = '#/'`);
  await page.waitFor(`document.querySelector('.room h2').textContent === 'Favoritos'`);
  if (shots) await page.screenshot(`${shots}/inicio.png`);
});

await scenario('luz: encender/apagar, brillo y temperatura de color', async ({ page, ha }) => {
  await configure(page, ha);
  await page.click('[data-toggle="light.salon"]');
  await page.waitFor(`document.querySelector('[data-toggle="light.salon"]').getAttribute('aria-checked') === 'false'`);
  assert.equal(lastCall(ha).service, 'turn_off');
  await open(page, 'light.salon');
  await page.setValue('[data-act=brightness]', 80);
  await waitCall(ha, 2);
  assert.deepEqual(lastCall(ha).data, { entity_id: 'light.salon', brightness_pct: 80 });
  await page.setValue('[data-act=colortemp]', 4000);
  await waitCall(ha, 3);
  assert.equal(lastCall(ha).data.color_temp_kelvin, 4000);
});

await scenario('aire: objetivo, modo y ventilador', async ({ page, ha }) => {
  await configure(page, ha);
  await open(page, 'climate.aire');
  await page.click('[data-act=up]');
  await page.waitFor(`document.querySelector('#target').textContent.includes('25')`);
  await page.click('[data-act=down]');
  await page.click('[data-act=down]');
  await page.waitFor(`document.querySelector('#target').textContent.includes('23')`);
  await page.setValue('[data-act=fan]', 'high');
  await waitCall(ha, 4);
  assert.deepEqual(lastCall(ha), { domain: 'climate', service: 'set_fan_mode', data: { entity_id: 'climate.aire', fan_mode: 'high' } });
  await page.setValue('[data-act=mode]', 'heat');
  await waitCall(ha, 5);
  assert.equal(lastCall(ha).data.hvac_mode, 'heat');
});

await scenario('calefacción: encender y subir objetivo', async ({ page, ha }) => {
  await configure(page, ha);
  await open(page, 'climate.radiador');
  await page.click('[data-act=power]');
  await waitCall(ha, 1);
  assert.deepEqual(lastCall(ha).data, { entity_id: 'climate.radiador', hvac_mode: 'heat' });
  await page.waitFor(`document.querySelector('[data-act=power]').getAttribute('aria-checked') === 'true'`);
  await page.click('[data-act=up]');
  await page.waitFor(`document.querySelector('#target').textContent.includes('20,5')`);
});

await scenario('enchufe: encender desde Inicio', async ({ page, ha }) => {
  await configure(page, ha);
  await page.click('[data-toggle="switch.cafetera"]');
  await page.waitFor(`document.querySelector('[data-toggle="switch.cafetera"]').getAttribute('aria-checked') === 'true'`);
  assert.equal(ha.states.find((s) => s.entity_id === 'switch.cafetera').state, 'on');
});

await scenario('cambios en HA se reflejan en vivo', async ({ page, ha }) => {
  await configure(page, ha);
  ha.setState('switch.cafetera', 'on');
  await page.waitFor(`document.querySelector('[data-toggle="switch.cafetera"]').getAttribute('aria-checked') === 'true'`);
});

await scenario('sin conexión con HA: último estado y controles desactivados', async ({ page, ha }) => {
  await configure(page, ha);
  await ha.stop();
  await page.waitFor(`document.querySelector('.warn')?.textContent.includes('Sin conexión')`);
  assert.equal(await page.eval(`document.querySelectorAll('.dev').length`), 4);
  assert.equal(await page.eval(`[...document.querySelectorAll('.dev-toggle')].every((b) => b.disabled)`), true);
  await page.goto(app.url); // recarga con HA caído: sigue mostrando la caché
  await page.waitFor(`document.querySelectorAll('.dev').length === 4 && [...document.querySelectorAll('.dev-toggle')].every((b) => b.disabled)`);
  if (shots) await page.screenshot(`${shots}/sin-conexion.png`);
}, {});

await scenario('token revocado: error claro', async ({ page, ha }) => {
  await page.eval(`localStorage.setItem('md-settings', JSON.stringify({ url: ${JSON.stringify(ha.url)}, token: 'revocado' }))`);
  await page.goto(app.url);
  await page.waitFor(`document.querySelector('.warn')?.textContent.includes('token')`);
});

await scenario('PWA: abre sin red tras la primera visita', async ({ page }) => {
  await page.eval(`navigator.serviceWorker.ready.then(() => true)`);
  await page.setOffline(true);
  await page.goto(app.url);
  await page.waitFor(`document.querySelector('h1')?.textContent.includes('Mi Domótica')`);
  await page.setOffline(false);
});

await scenario('iPad: rejilla de 3 columnas o más y sin desbordamiento', async ({ page, ha }) => {
  await configure(page, ha);
  assert.ok((await page.eval(`getComputedStyle(document.querySelector('.grid')).gridTemplateColumns.split(' ').length`)) >= 3);
  assert.equal(await page.overflowX(), 0);
  if (shots) await page.screenshot(`${shots}/ipad.png`);
}, { width: 820, height: 1180 });

await scenario('iPhone: sin desbordamiento horizontal en Inicio, detalle y Ajustes', async ({ page, ha }) => {
  await configure(page, ha);
  for (const h of ['#/', '#/d/climate.aire', '#/d/light.salon', '#/ajustes']) {
    await page.eval(`location.hash = '${h}'`);
    await new Promise((r) => setTimeout(r, 200));
    assert.equal(await page.overflowX(), 0, `desborda en ${h}`);
  }
});

console.log(results.join('\n'));
console.log(failed ? `\n${failed} escenario(s) con fallos` : `\n${results.length} escenarios en verde`);
await browser.close();
app.stop();
process.exit(failed ? 1 : 0);
