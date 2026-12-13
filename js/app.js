// Punto de entrada. Las pantallas reales llegan en las tareas siguientes (ajustes, inicio, detalle).
import { VERSION } from './version.js';

const app = document.getElementById('app');
app.innerHTML = `
  <h1>Mi Domótica</h1>
  <div class="card">
    <p>Andamiaje listo. Conecta con tu Home Assistant desde Ajustes (próximamente).</p>
    <p class="muted">Versión ${VERSION}</p>
  </div>`;

if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('sw.js').catch((err) => console.warn('No se pudo registrar el service worker:', err));
}
