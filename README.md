# Mi Domótica

PWA personal para controlar las luces, el aire acondicionado, la calefacción y los enchufes de casa a través de tu servidor de Home Assistant. Funciona sin conexión mostrando el último estado conocido.

## Requisitos
- Node 22 (solo para servidor local y tests) · un Home Assistant accesible por HTTPS.

## Instalación y uso
```
npm start
```
Abre http://localhost:8099/ (también desde My Tools con `abrir-mi-domotica.ps1`).

**iPhone/iPad**: abre la URL de GitHub Pages en Safari → Compartir → «Añadir a pantalla de inicio».

## Comandos
| Acción | Comando |
|---|---|
| Tests | `npm test` |
| Iconos | `npm run icons` |
| Sincronizar versión | `npm run version:sync` |
| Servidor local | `npm start` |

## Estructura
```
index.html  sw.js  manifest.webmanifest  serve.mjs  my-tools.json
css/  js/  icons/  tools/  tests/  docs/
```

## Documentación
- [Diseño](docs/diseno.md) · [Decisiones (ADR)](docs/adr/)

## Qué no hace
- No tiene servidor propio ni envía datos a terceros: el token de Home Assistant solo vive en tu dispositivo.
- Sin notificaciones push.
