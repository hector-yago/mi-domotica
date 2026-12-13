// Prepara dist/ para GitHub Pages: solo lo que publica la app (nada de tests, docs ni herramientas).
import { cpSync, mkdirSync, rmSync } from 'node:fs';

const root = new URL('../', import.meta.url);
const dist = new URL('dist/', root);
rmSync(dist, { recursive: true, force: true });
mkdirSync(dist, { recursive: true });
for (const f of ['index.html', 'sw.js', 'manifest.webmanifest']) cpSync(new URL(f, root), new URL(f, dist));
for (const d of ['css', 'js', 'icons']) cpSync(new URL(`${d}/`, root), new URL(`${d}/`, dist), { recursive: true });
console.log('dist/ listo para GitHub Pages');
