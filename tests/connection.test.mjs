import test from 'node:test';
import assert from 'node:assert/strict';
import { startMockHa } from './mock-ha.mjs';
import { HaError, normalizeUrl, testConnection, fetchStates, callService } from '../js/ha-client.js';
import { createConnection } from '../js/connection.js';
import { loadSettings, saveSettings, requestPersistence } from '../js/settings.js';

const memStorage = () => {
  const m = new Map();
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) };
};
const light = { entity_id: 'light.salon', state: 'off', attributes: { friendly_name: 'Salón' } };
const until = async (cond, ms = 3000) => {
  const t = Date.now();
  while (!cond()) {
    if (Date.now() - t > ms) throw new Error('timeout esperando condición');
    await new Promise((r) => setTimeout(r, 10));
  }
};

test('normalizeUrl: HTTPS obligatorio salvo localhost', () => {
  assert.equal(normalizeUrl('https://casa.example.org:8123/'), 'https://casa.example.org:8123');
  assert.equal(normalizeUrl('http://localhost:8123'), 'http://localhost:8123');
  assert.throws(() => normalizeUrl('http://192.168.1.10:8123'), (e) => e instanceof HaError && e.code === 'url');
  assert.throws(() => normalizeUrl(''), (e) => e.code === 'url');
  assert.throws(() => normalizeUrl('ftp://x.org'), (e) => e.code === 'url');
  assert.throws(() => normalizeUrl('casa'), (e) => e.code === 'url');
});

test('REST: prueba de conexión, estados y servicios contra el servidor simulado', async () => {
  const ha = await startMockHa({ states: [light] });
  try {
    assert.deepEqual(await testConnection({ url: ha.url, token: ha.token }), { message: 'API running.' });
    assert.equal((await fetchStates({ url: ha.url, token: ha.token })).length, 1);
    await callService({ url: ha.url, token: ha.token }, 'light', 'turn_on', { entity_id: 'light.salon' });
    assert.deepEqual(ha.calls[0], { domain: 'light', service: 'turn_on', data: { entity_id: 'light.salon' } });
  } finally {
    await ha.stop();
  }
});

test('REST: errores claros (token malo, servidor caído, sin token)', async () => {
  const ha = await startMockHa();
  const url = ha.url;
  await assert.rejects(testConnection({ url, token: 'malo' }), (e) => e.code === 'auth' && /token/.test(e.message));
  await assert.rejects(testConnection({ url, token: '' }), (e) => e.code === 'auth');
  await ha.stop();
  await assert.rejects(testConnection({ url, token: 'x' }), (e) => e.code === 'network' && /contactar/.test(e.message));
});

test('conexión: conecta por WebSocket, recibe cambios y guarda caché', async () => {
  const ha = await startMockHa({ states: [light] });
  const storage = memStorage();
  const conn = createConnection({ settings: () => ({ url: ha.url, token: ha.token }), storage, WebSocketImpl: WebSocket, fetch });
  try {
    conn.start();
    await until(() => conn.snapshot.status === 'connected');
    assert.equal(conn.snapshot.states.length, 1);
    assert.equal(conn.snapshot.controlsEnabled, true);
    await conn.call('light', 'turn_on', { entity_id: 'light.salon' });
    await until(() => conn.snapshot.states[0].state === 'on');
    assert.ok(storage.getItem('md-state-cache').includes('"on"'));
  } finally {
    conn.stop();
    await ha.stop();
  }
});

test('conexión: token inválido → auth-error sin reconectar', async () => {
  const ha = await startMockHa();
  const conn = createConnection({ settings: () => ({ url: ha.url, token: 'malo' }), storage: memStorage(), WebSocketImpl: WebSocket, fetch });
  try {
    conn.start();
    await until(() => conn.snapshot.status === 'auth-error');
    assert.match(conn.snapshot.error, /token/);
    assert.equal(conn.snapshot.controlsEnabled, false);
  } finally {
    conn.stop();
    await ha.stop();
  }
});

test('conexión: sin conexión muestra la caché y desactiva los controles', async () => {
  const ha = await startMockHa({ states: [light] });
  const storage = memStorage();
  const timers = [];
  const mk = () => createConnection({ settings: () => ({ url: ha.url, token: ha.token }), storage, WebSocketImpl: WebSocket, fetch, setTimer: (fn) => timers.push(fn) && 0, clearTimer() {} });
  const first = mk();
  first.start();
  await until(() => first.snapshot.status === 'connected');
  first.stop();
  await ha.stop(); // HA cae

  const second = mk();
  second.start();
  await until(() => second.snapshot.status === 'offline');
  assert.equal(second.snapshot.states.length, 1, 'muestra el último estado');
  assert.ok(second.snapshot.cachedAt, 'indica desde cuándo');
  assert.equal(second.snapshot.controlsEnabled, false);
  await assert.rejects(second.call('light', 'turn_on', {}), (e) => e.code === 'network');
  second.stop();
});

test('conexión: sin ajustes → unconfigured; URL http no local → error claro y sin conectar', () => {
  const a = createConnection({ settings: () => ({ url: '', token: '' }), storage: memStorage() });
  a.start();
  assert.equal(a.snapshot.status, 'unconfigured');
  const b = createConnection({ settings: () => ({ url: 'http://192.168.1.5:8123', token: 't' }), storage: memStorage() });
  b.start();
  assert.equal(b.snapshot.status, 'offline');
  assert.match(b.snapshot.error, /HTTPS/);
});

test('ajustes: se guardan solo en el almacenamiento dado y persist se informa', async () => {
  const st = memStorage();
  assert.deepEqual(loadSettings(st), { url: '', token: '' });
  saveSettings({ url: 'https://a.org', token: 'abc' }, st);
  assert.deepEqual(loadSettings(st), { url: 'https://a.org', token: 'abc' });
  assert.equal(await requestPersistence({ storage: { persist: async () => true } }), 'persistente');
  assert.equal(await requestPersistence({ storage: { persist: async () => false } }), 'no-persistente');
  assert.equal(await requestPersistence({}), 'no-disponible');
});

test('estancias: se leen de HA y se cachean junto al estado', async () => {
  const ha = await startMockHa({ states: [light], rooms: { 'light.salon': 'Salón' } });
  const storage = memStorage();
  const conn = createConnection({ settings: () => ({ url: ha.url, token: ha.token }), storage, WebSocketImpl: WebSocket, fetch });
  try {
    conn.start();
    await until(() => conn.snapshot.rooms['light.salon'] === 'Salón');
    assert.ok(storage.getItem('md-state-cache').includes('Salón'));
  } finally {
    conn.stop();
    await ha.stop();
  }
});
