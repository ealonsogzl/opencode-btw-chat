# opencode-btw-chat

Convierte el `/btw` de OpenCode Desktop, que responde una sola pregunta, en un **chat lateral** que conoce la sesión y puede pasarle mensajes a la principal.

- `/btw ¿por qué usas CSV aquí?` abre un chat en el panel derecho. La principal sigue trabajando y no lo ve.
- El chat puede leer archivos y buscar, pero no editar, ejecutar comandos ni lanzar subagentes.
- «Dile que use Parquet» prepara un mensaje para la principal. Solo se envía si lo apruebas.
- Si la principal avanza, el chat recibe las novedades con la siguiente pregunta.
- Los chats cerrados se reabren desde «Chats laterales», en el panel derecho sin pestañas.

## Instalar

Solo Linux, OpenCode Desktop estable. Probado con la **2.6.7**.

```bash
./install.sh            # instalar o actualizar
./install.sh --remove   # volver al /btw original
```

Después reinicia OpenCode y acepta el aviso de «BTW (chat)». El plugin pide `server-write` para crear el chat y enviar los mensajes.

## Cómo funciona

| Parte | Carpeta | Qué hace |
|---|---|---|
| Interfaz | `gui/btw` | Sustituye al `/btw` integrado: crea un fork archivado de la sesión, lo marca con `metadata.btw.main` y dibuja el chat |
| Servidor | `server` | A partir de esa marca, rechaza las herramientas que escriben, añade las novedades y ofrece `btw_handoff` |

Las herramientas se rechazan al ejecutarse en lugar de ocultarse, para que el fork conserve la misma lista que la principal y reutilice su caché.

## Límites

- No admite adjuntos ni cambiar de modelo: usa el de la principal.
- La conversación principal no muestra un aviso visible cuando llega un mensaje del chat.
- Usa funciones experimentales de OpenCode, así que una actualización puede romperlo.
- Si se integra [anomalyco/opencode#69799](https://github.com/anomalyco/opencode/pull/69799), este plugin dejará de hacer falta.

## Pruebas

Usan un servidor aislado y un modelo simulado; no tocan tus sesiones.

```bash
tests/run.sh /usr/share/opencode/opencode-cli server 47267 47367
```

Para probar la interfaz real sin ventana, deja un servidor abierto y lanza un caso, que guarda una captura en `.runs/`:

```bash
DRIVE=hold.py tests/run.sh /usr/share/opencode/opencode-cli gui 47268 47368 &
sleep 11
tests/case.sh ask 13 '{"events":[{"t":5,"type":"tap","key":"prompt"},{"t":5.5,"type":"type","text":"/btw hola","every":0.03},{"t":8,"type":"key","name":"Enter"}]}'
rm .runs/gui/hold   # cierra el servidor
```
