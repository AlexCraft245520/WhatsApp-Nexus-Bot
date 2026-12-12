import makeWASocket, {
  DisconnectReason,
  useMultiFileAuthState,
  fetchLatestBaileysVersion,
} from '@whiskeysockets/baileys';
import qrcode from 'qrcode-terminal';
import pino from 'pino';
import { config } from './config.js';
import { handle, rememberContact } from './src/handlers/messages.js';
import { setSock, setConnected, ownerNotice, serverAlert } from './src/services/notify.js';
import { monitor } from './src/services/monitor.js';
import { say, warn } from './src/services/log.js';
import { initializeFirebase, initializeOwnerActivity, event } from './src/db/firebase.js';

let socket;
let stopping = false;
let reconnectTimer = null;
let pairingRequested = false;
let starting = false;

async function start() {
  if (starting || stopping) return;
  starting = true;
  try {
    const { state, saveCreds } = await useMultiFileAuthState('./session');
    let version;
    try { ({ version } = await fetchLatestBaileysVersion()); }
    catch (err) { warn('No se pudo consultar la versión de WhatsApp; se usará la versión predeterminada:', err.message); }

    socket = makeWASocket({
      ...(version ? { version } : {}),
      auth: state,
      logger: pino({ level: 'silent' }),
      browser: ['NEXUS Assistant', 'Chrome', '1.0.0'],
      printQRInTerminal: false,
      markOnlineOnConnect: false,
      syncFullHistory: false,
      generateHighQualityLinkPreview: false,
    });
    setSock(socket);
    setConnected(false);
    socket.ev.on('creds.update', saveCreds);
    socket.ev.on('contacts.upsert', contacts => contacts.forEach(rememberContact));
    socket.ev.on('contacts.update', contacts => contacts.forEach(rememberContact));

    socket.ev.on('connection.update', async update => {
      if (update.qr && !state.creds.registered) {
        if (['qr', 'both'].includes(config.authMode)) {
          say('📷 Escanea el QR desde WhatsApp → Dispositivos vinculados.');
          qrcode.generate(update.qr, { small: true });
        }
        if (['pairing', 'both'].includes(config.authMode) && !pairingRequested) {
          pairingRequested = true;
          try {
            const code = await socket.requestPairingCode(config.pairing);
            say('🔐 CÓDIGO DE VINCULACIÓN (no lo compartas):');
            console.log(`\n╔══════════════════════════╗\n║        ${code}         ║\n╚══════════════════════════╝\n`);
            say('En WhatsApp: Dispositivos vinculados → Vincular con número de teléfono.');
          } catch (err) {
            pairingRequested = false;
            warn('No se pudo generar el código de vinculación:', err.message);
          }
        }
      }

      if (update.connection === 'open') {
        pairingRequested = false;
        setConnected(true);
        say('💚 WhatsApp conectado correctamente.');
        await ownerNotice('💚 *NEXUS Assistant está conectado y operativo.*');
        await event('whatsapp_connected');
      }

      if (update.connection === 'close') {
        setConnected(false);
        const statusCode = update.lastDisconnect?.error?.output?.statusCode;
        warn('Conexión de WhatsApp cerrada. Código:', statusCode);
        try { await event('whatsapp_disconnected', { statusCode }); } catch {}
        if (statusCode === DisconnectReason.loggedOut) {
          await ownerNotice('🔐 *NEXUS perdió la sesión de WhatsApp.* Debes volver a vincularlo.');
          return;
        }
        if (!stopping && !reconnectTimer) {
          reconnectTimer = setTimeout(() => {
            reconnectTimer = null;
            start().catch(err => serverAlert('No se pudo reconectar WhatsApp', err));
          }, 5000);
        }
      }
    });

    socket.ev.on('messages.upsert', async ({ messages, type }) => {
      for (const message of messages) {
        // 'notify' contiene mensajes nuevos. 'append' se usa para observar mensajes propios
        // recientes enviados desde el teléfono u otros dispositivos vinculados.
        const ownRecent = Boolean(message.key?.fromMe)
          && Number(message.messageTimestamp || 0) * 1000 > Date.now() - 3 * 60 * 1000;
        if (type !== 'notify' && !(type === 'append' && ownRecent)) continue;
        try { await handle(socket, message); }
        catch (err) { await serverAlert('Error procesando un mensaje', err); }
      }
    });
  } finally {
    starting = false;
  }
}

process.on('uncaughtException', err => { serverAlert('Excepción no controlada', err); });
process.on('unhandledRejection', reason => { serverAlert('Promesa rechazada sin controlar', reason); });

async function shutdown(signal) {
  if (stopping) return;
  stopping = true;
  if (reconnectTimer) clearTimeout(reconnectTimer);
  await ownerNotice(`🛑 *NEXUS se está apagando.* Señal: ${signal}`);
  try { socket?.end(new Error(`Shutdown: ${signal}`)); } catch {}
  process.exit(0);
}
process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));

async function boot() {
  await initializeFirebase();
  await initializeOwnerActivity();
  monitor();
  await start();
  say('🚀 NEXUS Assistant iniciado.');
}

boot().catch(async err => {
  await serverAlert('No se pudo iniciar NEXUS', err);
  console.error('❌ Inicio cancelado:', err.message);
  process.exit(1);
});
