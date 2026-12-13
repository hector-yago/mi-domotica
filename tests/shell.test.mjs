// El shell del service worker debe listar todo lo que publica la app (perfiles/web-spa/pwa.md).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync } from 'node:fs';

const root = new URL('../', import.meta.url);
const sw = readFileSync(new URL('sw.js', root), 'utf8');
const shell = [...sw.slice(sw.indexOf('const SHELL'), sw.indexOf('];')).matchAll(/'([^']+)'/g)].map((m) => m[1]);

test('todo js/*.js y css/*.css está en el shell del service worker', () => {
  const publicados = [
    ...readdirSync(new URL('js/', root)).map((f) => `js/${f}`),
    ...readdirSync(new URL('css/', root)).map((f) => `css/${f}`),
  ];
  for (const f of publicados) assert.ok(shell.includes(f), `falta en SHELL: ${f}`);
});

test('todo lo que lista el shell existe', () => {
  for (const f of shell.filter((f) => f !== './')) assert.ok(existsSync(new URL(f, root)), `no existe: ${f}`);
});

test('el manifest es instalable: iconos 192/512, maskable y standalone', () => {
  const m = JSON.parse(readFileSync(new URL('manifest.webmanifest', root), 'utf8'));
  assert.equal(m.display, 'standalone');
  for (const i of m.icons) assert.ok(existsSync(new URL(i.src, root)), `falta icono ${i.src}`);
  assert.ok(m.icons.some((i) => i.sizes === '192x192'));
  assert.ok(m.icons.some((i) => i.sizes === '512x512' && i.purpose === 'maskable'));
});

test('la versión del service worker coincide con package.json', () => {
  const { version } = JSON.parse(readFileSync(new URL('package.json', root), 'utf8'));
  assert.match(sw, new RegExp(`const VERSION = '${version.replace(/\./g, '\\.')}'`));
});
