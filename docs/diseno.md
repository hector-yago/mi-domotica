# Diseño, comandos y publicación de mi-domotica

Detalle específico del proyecto. Decisiones de alcance: `docs/adr/`.

## Stack y comandos
- JS plano modular (ES modules), sin build ni dependencias. Node 22 solo para tests y servidor local.
- `npm test` (unitarios) · `npm run e2e` (Edge/Chrome sin cabeza contra un HA simulado, `tests/mock-ha.mjs`) · `npm start` (puerto 8099) · `npm run icons` · `npm run version:sync`. My Tools lo lanza con `abrir-mi-domotica.ps1` (`-Parar`, `-SoloComprobar`).

## Reglas de diseño
- Dispositivos soportados: luz (on/off, brillo, color/temperatura), clima/AC (on/off, objetivo, modo, ventilador), calefacción (on/off, objetivo) y enchufe.
- Home Assistant es el puente (REST + WebSocket). La lógica de mapeo de entidades vive en módulos puros (sin DOM, reloj ni red).
- URL y token de HA: solo `localStorage` del dispositivo, con `navigator.storage.persist()`. Nada en el repo.
- HTTPS obligatorio salvo `localhost`. Desde GitHub Pages (HTTPS) un HA en `http://` queda bloqueado por contenido mixto: en casa también se necesita una URL HTTPS de HA.
- Sin conexión: se muestra el último estado en caché y los controles quedan desactivados.
- Tema claro/oscuro automático según el sistema; texto en castellano; código en inglés. Usar siempre `localhost`, no `127.0.0.1`.

## Publicación
- Versión en `package.json` + `npm run version:sync`. Release una vez al final de la cola (skill `release`): `npm run secretos`, `npm test`, `npm run e2e`, `git push` a `main`; el workflow `.github/workflows/pages.yml` repite secretos, tests y e2e, construye `dist/` (`npm run build`) y despliega en GitHub Pages (`https://hector-yago.github.io/mi-domotica/`).
