# 0001. Home Assistant como puente (excepción a «sin backend»)

- **Estado**: aceptada
- **Fecha**: 2026-12-13

## Contexto
El perfil `web-spa` exige «sin backend». Controlar dispositivos de casa requiere hablar con algún sistema que los gobierne. Home Assistant (HA) ya existe en la red del usuario y expone API REST y WebSocket.

## Opciones consideradas
| Opción | Coste / consecuencias |
|---|---|
| A. Usar HA como puente desde la PWA | Sin servidor propio ni código de integración por marca; depende de que HA sea accesible (HTTPS, token) |
| B. Backend propio que integre cada dispositivo | Mucho código y mantenimiento; contradice el perfil de forma más fuerte |
| C. Integración directa con cada fabricante | Cuentas y APIs distintas, claves en el cliente |

## Decisión
Opción A. La app es solo cliente de HA; no añade backend propio. URL y token de acceso (de larga duración) se guardan únicamente en el `localStorage` del dispositivo.

## Consecuencias
- Excepción acotada: se comunica con un servidor del usuario, no con terceros; sin telemetría.
- HTTPS obligatorio salvo `localhost`; en casa HA necesita URL HTTPS por contenido mixto.
- Sin conexión a HA, solo se ve el último estado en caché con los controles desactivados.
- El token es un secreto: nunca en repo, logs ni documentación.
