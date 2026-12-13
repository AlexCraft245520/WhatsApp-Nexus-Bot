<div align="center">

# 🤖 Nexus Assistant

### Asistente inteligente de WhatsApp para Node.js

[![Node.js](https://img.shields.io/badge/Node.js-22+-339933?style=for-the-badge&logo=node.js&logoColor=white)](https://nodejs.org/)
[![Baileys](https://img.shields.io/badge/Baileys-Multi_Device-25D366?style=for-the-badge&logo=whatsapp&logoColor=white)](https://github.com/WhiskeySockets/Baileys)
[![KataBump](https://img.shields.io/badge/KataBump-Compatible-5865F2?style=for-the-badge)](https://katabump.com/)
[![Open Source](https://img.shields.io/badge/Código-Abierto-F5A623?style=for-the-badge&logo=opensourceinitiative&logoColor=white)](https://opensource.org/)

NEXUS conecta WhatsApp mediante Baileys y combina respuestas de IA, administración de chats, recordatorios, clima, memoria local y monitorización interna.

</div>

## 🤝 Colaboración

| Participante | Contribución |
|---|---|
| [AlexCraft245520](https://github.com/AlexCraft245520) | Propietario del proyecto y repositorio |
| [Josxe155](https://github.com/Josxe155) | Colaborador del desarrollo |

## ✨ Funciones principales

- 💬 Conversaciones con memoria por usuario.
- 🔐 Vinculación por QR, código telefónico o ambos métodos.
- 🧠 Groq, OpenRouter, Gemini y Ollama local.
- 🔥 Firebase Admin con respaldo automático en almacenamiento local.
- 👥 Control de grupos, silenciamiento y mantenimiento.
- 🔒 Abrir o cerrar grupos con `.grupo abrir|cerrar` (solo propietario; el bot necesita ser administrador).
- 🖼️ Análisis de imágenes, stickers, audio, PDF/texto y videos breves con límites de tamaño y duración.
- 📡 Codificación y decodificación Morse local con `.morse`.
- 📝 Recordatorios, clima, formato WhatsApp y diagnóstico del sistema.
- 🩺 Monitor interno sin servidores HTTP ni puertos adicionales.

## 📦 1. Requisitos y ejecución

- Node.js 22 o superior.
- Un entorno que permita ejecutar procesos Node.js de forma continua.
- Conexión saliente a Internet (WhatsApp y los proveedores de IA).
- Almacenamiento persistente para la carpeta `session/` y `data/`.

`index.js` y `package.json` están en la raíz. En el hosting, selecciona esta carpeta como proyecto, instala dependencias y ejecuta `npm start` (o `node index.js` si el panel lo solicita). No hay dependencia de un proveedor de hosting específico.

## 🚀 2. Despliegue en KataBump

1. Selecciona la carpeta del proyecto como proyecto Node.js.
2. Usa Node.js 22 o superior y ejecuta `npm install` seguido de `npm start`.
3. Mantén persistentes `session/` y `data/`; al migrar, conserva ambas carpetas para no perder la vinculación y la memoria local.
4. Usa `NEXUS_AUTH_MODE=pairing` para mostrar solo el código de teléfono, `qr` para solo QR o `both` para ambos. El único teléfono es `NEXUS_OWNER`, que también se usa para vinculación; no hay un segundo número. En `both` el QR se imprime una vez por conexión y también se solicita el código. Puedes fijar un código memorable de 8 caracteres con `NEXUS_PAIRING_CODE`; si se deja vacío, Baileys genera uno automáticamente.

Variables recomendadas en KataBump:

| Variable | Uso |
|---|---|
| `NEXUS_OWNER` | Número internacional del propietario |
| `NEXUS_AUTH_MODE` | `pairing`, `qr` o `both` |
| `NEXUS_PAIRING_CODE` | Código opcional de exactamente 8 caracteres |
| `NEXUS_OWNER_NAME` | Nombre de respaldo del propietario (por defecto Alexander) |
| `NEXUS_PRESENCE_IDLE_MS` | Ventana de presencia: se limita entre 15 y 60 segundos |
| `NEXUS_AI_DAILY_LIMIT` | Máximo global diario (por defecto 40 llamadas) |
| `NEXUS_AI_DAILY_USER_LIMIT` | Máximo diario por usuario (por defecto 10 llamadas) |
| `NEXUS_MAX_MEDIA_BYTES` | Tamaño máximo de un adjunto (por defecto 12 MiB) |
| `NEXUS_MAX_VIDEO_SECONDS` | Duración máxima de video (por defecto 30 s) |
| `GROQ_VISION_MODEL` | Modelo vision opcional para imágenes |
| `OPENROUTER_VISION_MODEL` | Modelo vision opcional para imágenes |
| `NEXUS_STORE_CONTENT` | `true` para guardar texto original de mensajes; por defecto no se almacena |
| `NEXUS_AI_ORDER` | Orden de proveedores, separado por comas |
| `GROQ_API_KEY` | Clave gratuita de Groq |
| `OPENROUTER_API_KEY` | Clave gratuita de OpenRouter |
| `GEMINI_API_KEY` | Clave gratuita de Gemini |
| `OPENWEATHER_API_KEY` | Clave opcional para el clima |
| `FIREBASE_ENABLED` | `true` o `false` |
| `FIREBASE_DATABASE_URL` | URL de Realtime Database |
| `FIREBASE_SERVICE_ACCOUNT_PATH` | Ruta local del JSON de Firebase, por ejemplo `./firebase-service-account.json` |

Si descargas el repositorio desde GitHub como ZIP, `config.js` estará incluido como plantilla segura. Configura `NEXUS_OWNER` antes de iniciar; sin ese número el proceso termina con un error claro. Si comprimes una carpeta local después de vincular WhatsApp, conserva `session/` solo en almacenamiento privado del servidor y excluye `firebase-service-account.json`, `data/nexus-local.json`, `node_modules/`, `logs/` y archivos temporales.

KataBump no necesita abrir un puerto HTTP: el proceso mantiene la conexión de WhatsApp internamente.

## ⚙️ 3. Configuración central: `config.js`

No se utiliza `dotenv` ni hace falta un archivo `.env`. En producción, configura los valores en las variables de entorno de KataBump; `config.js` solo contiene valores por defecto no secretos.

- Un solo número internacional `NEXUS_OWNER`, usado como propietario y para vincular.
- Método de autenticación QR/código telefónico.
- Nombre, prefijo, zona horaria, modo de chats y control de grupos permitidos/deshabilitados.
- Tiempos de ausencia y de reportes.
- Credenciales y modelos de Groq, OpenRouter y Gemini.
- Clave de OpenWeather, si deseas el comando de clima.
- Activación y datos de Firebase, si decides usarlo.

El repositorio incluye una plantilla segura de `config.js` sin números personales ni claves privadas. El texto original de mensajes no se guarda por defecto (`NEXUS_STORE_CONTENT=false`); la memoria conversacional necesaria para responder sí se conserva en la base activa. Activa el registro de contenido solo si lo necesitas y lo has informado a los usuarios.

## 🔥 4. Firebase y KataBump

Firebase está activado por defecto para el proyecto `nexus-whatsapp-assistant`. Si falta la cuenta de servicio o una base no está disponible, NEXUS informa el problema y conserva el almacenamiento local como respaldo. Para desactivarlo explícitamente, define `FIREBASE_ENABLED=false`.

La base local permite conservar configuración operativa, chats silenciados, avisos de ausencia, actividad del propietario, recordatorios y memoria conversacional entre reinicios. Si no activas Firebase, estas funciones siguen disponibles en el mismo proyecto Node.js.

Para conectar el proyecto `nexus-whatsapp-assistant` en KataBump:

1. Revoca cualquier clave de cuenta de servicio que se haya compartido en un chat o commit y genera una nueva desde Google Cloud IAM. No reutilices una clave expuesta.
2. Sube el JSON nuevo como secreto/archivo privado del servicio en KataBump, con ruta `./firebase-service-account.json`. No lo añadas al repositorio.
3. Configura estas variables en el panel de entorno de KataBump:

	| Variable | Valor |
	|---|---|
	| `FIREBASE_ENABLED` | `true` |
	| `FIREBASE_PROJECT_ID` | `nexus-whatsapp-assistant` |
	| `FIREBASE_DATABASE_URL` | `https://nexus-whatsapp-assistant-default-rtdb.firebaseio.com` (o la URL que muestre Firebase Console → Realtime Database → Datos) |
	| `FIREBASE_SERVICE_ACCOUNT_PATH` | `./firebase-service-account.json` |

4. En IAM, otorga a la cuenta de servicio solo los permisos de servidor necesarios para leer y escribir en Firestore y Realtime Database. No uses credenciales de una cuenta personal.
5. Instala dependencias con `npm install` para incluir `firebase-admin`, que se carga solo cuando Firebase está habilitado.

No inventes el `FIREBASE_DATABASE_URL`: Firebase puede asignar hosts distintos según región y fecha de creación de la base. Si no está configurada, Firestore seguirá funcionando y Realtime Database usará el almacenamiento local hasta que se añada.

### Reglas y seguridad

Los archivos `database.rules.json` y `firestore.rules` deniegan lectura y escritura a clientes no privilegiados. Se configuran en `firebase.json` y el proyecto predeterminado está definido en `.firebaserc`. Para desplegar ambas reglas desde una terminal autenticada con Firebase CLI, ejecuta:

```bash
npx firebase-tools deploy --only database,firestore:rules --project nexus-whatsapp-assistant
```

NEXUS usa Firebase Admin SDK desde el servidor; ese SDK se autentica mediante IAM y no está limitado por las reglas cliente. No cambies las reglas a `true` para “arreglar” permisos: corrige los permisos IAM de la cuenta de servicio.

El archivo de servicio debe pertenecer al mismo proyecto indicado por `FIREBASE_PROJECT_ID`. El arranque valida el proyecto y muestra por separado el estado de Firestore y Realtime Database con `.status`. Las claves de cuenta de servicio son secretos: no las envíes por WhatsApp, correo, issues o chat.

Si no vas a usar Firebase, puedes instalar solo las dependencias necesarias con `npm install --omit=optional`; así no se instala `firebase-admin`.

Si las credenciales, la red o una de las bases no están disponibles, NEXUS no cancela el inicio: registra una advertencia y continúa con almacenamiento local para esa base. Firestore y Realtime Database se inicializan de forma independiente.

Con Firebase conectado, se usan:
- Realtime Database: `nexus/settings`, `nexus/muted`, `nexus/absence`, `nexus/owner`.
- Cloud Firestore: `users/{senderKey}/messages`, `users/{senderKey}/memory`, `reminders`, `nexus_events`.

**¿Firebase es necesario al 100%? No.** Solo es necesario si quieres que la base de datos esté centralizada en Firebase y disponible fuera del proceso/servidor donde corre NEXUS. Para usar el bot en un único hosting, la base local es suficiente para el funcionamiento básico.

## 📱 5. WhatsApp

- Baileys conecta la cuenta de WhatsApp.
- El QR se muestra directamente en la consola.
- También se puede usar el código telefónico de vinculación mediante `requestPairingCode`.
- Si WhatsApp cierra la sesión por desconexión o cierre de cuenta, NEXUS limpia las credenciales obsoletas y solicita una nueva vinculación.
- Los errores temporales usan reconexión con espera creciente para evitar bucles rápidos.
- La presencia se marca activa tras actividad y vuelve a no disponible tras 30 segundos por defecto (ajustable entre 15 y 60 segundos).
- La “última vez” visible la controla la cuenta y la privacidad de WhatsApp; Baileys no puede fijar una hora de última conexión personalizada.
- `config.authMode` acepta `qr`, `pairing` o `both`.
- La sesión se guarda en `session/`; conserva esa carpeta al reiniciar o migrar de hosting para no tener que vincular de nuevo.

En WhatsApp: **Dispositivos vinculados** → **Vincular dispositivo** para QR, o **Vincular con número de teléfono** para el código. No compartas el QR ni el código.

## ⌨️ 6. Comandos

| Comando | Permiso | Reacción de éxito |
|---|---|---|
| `.on` | Propietario | 🟢 |
| `.off` | Propietario | 🔴 |
| `.status` | Propietario | 📊 |
| `.mute` | Propietario | 🔕 |
| `.unmute` | Propietario | 🔔 |
| `.mantenimiento on/off` | Propietario | 🧰 |
| `.stats` | Propietario | 📈 |
| `.pendientes` | Propietario | 📬 |
| `.resuelto ID` | Propietario | ☑️ |
| `.idgrupo` | Propietario, dentro de un grupo | 🆔 |
| `.grupo abrir/cerrar` | Propietario; el bot debe ser administrador | 👥 |
| `.recordatorio texto` | Cualquier usuario | 📝 |
| `.clima ciudad` | Cualquier usuario; requiere OpenWeather | 🌦️ |
| `.ayuda` | Cualquier usuario | 💡 |
| `.ping` | Cualquier usuario | 🏓 |
| `.hora` | Cualquier usuario | 🕒 |
| `.morse texto` | Cualquier usuario; codifica o decodifica sin IA | 📡 |
| `.feedback comentario` | Cualquier usuario; envía comentario al propietario | 💭 |
| `.olvidar` | Cualquier usuario | 🧹 |

Los comandos administrativos solo los puede ejecutar el número configurado como propietario. Comando desconocido, falta de permisos o error: ❌.

El análisis multimodal usa Gemini; Groq/OpenRouter se usan para imágenes solo si configuras expresamente sus modelos vision. Los formatos admitidos son JPEG/PNG/WebP/GIF, MP4/WebM, audio OGG/MP3/MP4/AAC/WAV/FLAC, PDF y texto plano; los audio-stickers se envían como WebP+audio cuando Baileys expone ambas partes. El límite por defecto es 12 MiB y 30 segundos de video, con techo duro de 15 MiB y 60 segundos. Las cuotas gratuitas dependen del proveedor y pueden cambiar. NEXUS limita llamadas a 40 globales y 10 por número cada día, contando cada intento de proveedor, persistidas localmente; no se guarda el archivo multimedia.

El texto original de mensajes sigue desactivado por defecto. La memoria conversacional guarda el texto/caption o un marcador del adjunto y la respuesta, nunca el contenido binario. `NEXUS_STORE_CONTENT=true` permite guardar el texto original si es necesario e informado a los usuarios.

## 🧠 7. IA y respaldo

Orden predeterminado: Groq → OpenRouter → Gemini. Cada proveedor se intenta según el orden de `config.ai.order`. Si uno falla o no devuelve texto, se intenta el siguiente. Si todos fallan, no se envía un error al chat del usuario; se avisa al propietario por privado cuando WhatsApp está conectado.

Modelos predeterminados:
- Groq: `openai/gpt-oss-120b`.
- OpenRouter: `openrouter/free`.
- Gemini: `gemini-2.5-flash`.
- Ollama local: `llama3.2:3b`, opcional y desactivado por defecto.

### Ollama local, gratuito y abierto

Instala Ollama y descarga un modelo compatible, por ejemplo:

```bash
ollama pull llama3.2:3b
ollama serve
```

En `config.js`, activa `ai.ollamaEnabled`, conserva `http://127.0.0.1:11434` si Ollama corre en el mismo servidor y añade `ollama` al final de `ai.order`. NEXUS usará ese proveedor después de los servicios remotos configurados y no necesita una clave API.

Las cuotas y la disponibilidad de los modelos gratuitos dependen de cada proveedor y pueden cambiar. Configura al menos una clave API para que el bot pueda generar respuestas.

La gestión de abrir/cerrar grupos se adaptó como función independiente a partir del patrón del plugin de grupos de [Liora](https://github.com/naruyaizumi/liora), publicado bajo licencia Apache-2.0. No se incorporó el bot completo ni sus funciones de pago o dependencias ajenas.

## 💾 8. Ausencia del propietario y memoria

La actividad del propietario se estima a partir de mensajes propios que la sesión de Baileys observe. Después de cinco horas sin actividad observada, el bot envía un aviso por chat y ofrece `.recordatorio`. En el mismo chat no repite el aviso hasta pasadas 24 horas.

Límite técnico: Baileys no permite consultar de forma fiable la última conexión privada de WhatsApp. El bot no puede conocer actividad anterior a su arranque ni mensajes que la sesión no sincronice; usa los mensajes propios que alcanza a observar.

La memoria conversacional se separa por número de usuario. Sin Firebase se guarda localmente en `data/nexus-local.json`; con Firebase se replica/consulta en Firestore.

## 🩺 9. Monitor interno, sin puerto

El monitor se ejecuta dentro del mismo proceso Node.js y envía al propietario un reporte privado cada cinco horas: estado de WhatsApp, Firebase/local, proveedores de IA configurados, tiempo activo, RAM del proceso, memoria libre del host y fecha/hora.

**NEXUS no abre un puerto, no crea un servidor HTTP y no necesita WebSocket ni un servidor externo.** El hosting solo debe mantener vivo el proceso Node.js.

Si el proceso completo o el servidor se apaga, el propio proceso no puede enviarse un aviso de WhatsApp. Detectar una caída total requiere una herramienta externa independiente; no es un requisito para que el bot funcione.

## 📁 10. Archivos y carpetas importantes

- `index.js`: punto de entrada, en la raíz.
- `config.js`: configuración y claves que debes completar.
- `src/`: lógica de WhatsApp, IA, almacenamiento y monitor interno.
- `session/`: credenciales de la sesión de WhatsApp.
- `data/nexus-local.json`: almacenamiento local persistente si Firebase está desactivado o no disponible.
- `logs/`: registros del proceso.
- `firebase-service-account.json`: solo si activas Firebase; nunca compartas este archivo.
- `test/robustness.test.js`: pruebas locales de autenticación, anti-spam y protección de secretos.

## ✅ 11. Verificación

Ejecuta `npm run check` para comprobar la sintaxis JavaScript y `npm test` para ejecutar las pruebas locales. Esa comprobación no sustituye una prueba real de vinculación de WhatsApp, claves API, permisos Firebase ni persistencia en tu hosting. Baileys es una integración no oficial con WhatsApp Web y puede verse afectada por cambios del servicio.
