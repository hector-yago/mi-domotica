# mi-domotica

- perfil: web-spa + pwa (excepción: sin build ni dependencias, JS plano) · estándares: v0.2.0
- Tipo: nuevo · Contexto: personal
- Propósito: PWA para controlar luces, AC, calefacción y enchufes de casa vía Home Assistant (HA). Diseño y comandos: `docs/diseno.md`

## Stack
- js-plano (`standards/stacks/js-plano/general.md`) · BD: no aplica

## Comandos
- tests: `npm test` · e2e: `npm run e2e` · iconos: `npm run icons` · arrancar: `npm start` (http://localhost:8099/)

## Excepciones a los estándares
- «Sin backend»: la app habla con Home Assistant (REST+WebSocket) como puente; no hay servidor propio. Ver `docs/adr/0001-home-assistant-como-puente.md`.
- URL y token de HA solo en `localStorage` del dispositivo; nunca en el repo, logs ni docs.

## Reglas propias
- Español, tema claro/oscuro automático (como task-reminder); lógica de dispositivos en módulos puros.
