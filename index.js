import makeWASocket, {
  DisconnectReason,
  useMultiFileAuthState,
  fetchLatestBaileysVersion,
} from '@whiskeysockets/baileys';
import qrcode from 'qrcode-terminal';
import pino from 'pino';
import { rm } from 'node:fs/promises';
import { config } from './config.js';
import { handle, rememberContact } from './src/handlers/messages.js';
import { setSock, setConnected, ownerNotice, serverAlert } from './src/services/notify.js';
import { monitor } from './src/services/monitor.js';
import { say, warn } from './src/services/log.js';
import { initializeFirebase, initializeOwnerActivity, event } from './src/db/firebase.js';
import { clampPresenceIdleMs, getBrowserIdentity, getReconnectDelay, isValidPairingNumber, normalizePairingNumber, shouldDisplayQr } from './src/services/auth.js';

let socket;
let socketConnected = false;
let stopping = false;
let reconnectTimer = null;
let pairingTimer = null;
let pairingRequested = false;
let pairingAttempts = 0;
let reconnectAttempts = 0;
let starting = false;
let presenceTimer = null;
let presenceAvailable = false;

function showPresenceBriefly(sock) {
  if (!socketConnected) return;
  if (!presenceAvailable) {
    presenceAvailable = true;
    sock.sendPresenceUpdate('available').catch(err => warn('No se pudo actualizar presencia:', err.message));
  }
  if (presenceTimer) clearTimeout(presenceTimer);
  presenceTimer = setTimeout(() => {
    presenceTimer = null;
    presenceAvailable = false;
    if (socketConnected && !stopping) sock.sendPresenceUpdate('unavailable').catch(err => warn('No se pudo cerrar presencia:', err.message));
  }, clampPresenceIdleMs(config.presenceIdleMs));
  presenceTimer.unref();
}

function clearReconnectTimer() {
  if (reconnectTimer) {
    clearTimeout(reconnectTimer);
    reconnectTimer = null;
  }
}

function scheduleReconnect(statusCode) {
  if (stopping || reconnectTimer) return;
  if ([401, 403, 405].includes(statusCode)) {
    warn('La sesión requiere vinculación manual; no se intentará reconectar automáticamente.', statusCode);
    return;
  }
  reconnectAttempts += 1;
  const delay = getReconnectDelay(statusCode, reconnectAttempts);
  warn(`Reconectando WhatsApp en ${Math.round(delay / 1000)} segundos. Intento ${reconnectAttempts}. Código: ${statusCode || 'desconocido'}`);
  reconnectTimer = setTimeout(() => {
    reconnectTimer = null;
    start().catch(err => serverAlert('No se pudo reconectar WhatsApp', err));
  }, delay);
}

async function requestPairingCode(sock) {
  if (pairingRequested || !['pairing', 'both'].includes(config.authMode)) return;
  const phoneNumber = normalizePairingNumber(config.owner);
  if (!isValidPairingNumber(phoneNumber)) {
    warn('Número de vinculación inválido:', config.owner);
    await serverAlert('No se pudo configurar el código de vinculación', new Error('NEXUS_OWNER debe contener entre 8 y 15 dígitos con código de país, sin + ni símbolos'));
    return;
  }
  pairingRequested = true;
  try {
    const customPairingCode = String(config.pairingCode || '').trim();
    if (config.pairingCode && !/^[A-Za-z0-9]{8}$/.test(customPairingCode)) {
      throw new Error('NEXUS_PAIRING_CODE debe tener exactamente 8 caracteres alfanuméricos');
    }
    const code = await sock.requestPairingCode(phoneNumber, customPairingCode || undefined);
    pairingAttempts = 0;
    say('🔐 CÓDIGO DE VINCULACIÓN (no lo compartas):');
    console.log(`\n╔══════════════════════════╗\n║        ${code}         ║\n╚══════════════════════════╝\n`);
    say('En WhatsApp: Dispositivos vinculados → Vincular con número de teléfono.');
  } catch (err) {
    pairingRequested = false;
    pairingAttempts += 1;
    if (pairingAttempts <= 5) {
      warn(`No se pudo generar el código de vinculación (intento ${pairingAttempts}/5):`, err.message);
      if (pairingTimer) clearTimeout(pairingTimer);
      pairingTimer = setTimeout(() => {
        pairingTimer = null;
        if (!stopping) requestPairingCode(sock).catch(serverError => serverAlert('Error solicitando código de vinculación', serverError));
      }, 5000 * pairingAttempts);
    } else {
      serverAlert('No se pudo generar el código de vinculación', err);
    }
  }
}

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
      browser: getBrowserIdentity(config.authMode, '3.5.0'),
      printQRInTerminal: false,
      markOnlineOnConnect: false,
      syncFullHistory: false,
      generateHighQualityLinkPreview: false,
    });
    let qrDisplayed = false;
    setSock(socket);
    setConnected(false);
    if (!state.creds.registered) {
      if (pairingTimer) clearTimeout(pairingTimer);
      // La documentación oficial pide llamar requestPairingCode inmediatamente
      // después de crear el socket; un retraso corto evita perder el enlace.
      pairingTimer = setTimeout(() => {
        pairingTimer = null;
        if (!stopping) requestPairingCode(socket).catch(err => serverAlert('Error solicitando código de vinculación', err));
      }, 500);
    }
    socket.ev.on('creds.update', saveCreds);
    socket.ev.on('contacts.upsert', contacts => contacts.forEach(rememberContact));
    socket.ev.on('contacts.update', contacts => contacts.forEach(rememberContact));

    socket.ev.on('connection.update', async update => {
      if (update.qr && !state.creds.registered) {
        if (shouldDisplayQr(config.authMode, qrDisplayed)) {
          qrDisplayed = true;
          say('📷 Escanea el QR desde WhatsApp → Dispositivos vinculados.');
          qrcode.generate(update.qr, { small: true });
        }
      }

      if (update.connection === 'open') {
        socketConnected = true;
        pairingRequested = false;
        pairingAttempts = 0;
        reconnectAttempts = 0;
        clearReconnectTimer();
        setConnected(true);
        say('💚 WhatsApp conectado correctamente.');
        await ownerNotice('💚 *Nexus Assistant está conectado y operativo.*');
        await event('whatsapp_connected');
      }

      if (update.connection === 'close') {
        socketConnected = false;
        setConnected(false);
        presenceAvailable = false;
        if (presenceTimer) clearTimeout(presenceTimer);
        presenceTimer = null;
        const statusCode = update.lastDisconnect?.error?.output?.statusCode;
        warn('Conexión de WhatsApp cerrada. Código:', statusCode);
        try { await event('whatsapp_disconnected', { statusCode }); } catch {}
        pairingRequested = false;
        if (statusCode === DisconnectReason.loggedOut) {
          try { await rm('./session', { recursive: true, force: true }); }
          catch (err) { warn('No se pudo limpiar la sesión cerrada:', err.message); }
          pairingRequested = false;
          reconnectAttempts = 0;
          await ownerNotice('🔐 *NEXUS cerró la sesión de WhatsApp.* Se limpiaron las credenciales; vincula otra vez con QR o código.');
          reconnectTimer = setTimeout(() => {
            reconnectTimer = null;
            start().catch(err => serverAlert('No se pudo iniciar la nueva vinculación', err));
          }, 3000);
          return;
        }
        scheduleReconnect(statusCode);
      }
    });

    socket.ev.on('messages.upsert', async ({ messages, type }) => {
      for (const message of messages) {
        // 'notify' contiene mensajes nuevos. 'append' se usa para observar mensajes propios
        // recientes enviados desde el teléfono u otros dispositivos vinculados.
        const ownRecent = Boolean(message.key?.fromMe)
          && Number(message.messageTimestamp || 0) * 1000 > Date.now() - 3 * 60 * 1000;
        if (type !== 'notify' && !(type === 'append' && ownRecent)) continue;
        showPresenceBriefly(socket);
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
  clearReconnectTimer();
  if (pairingTimer) clearTimeout(pairingTimer);
  if (presenceTimer) clearTimeout(presenceTimer);
  try { if (presenceAvailable) await socket?.sendPresenceUpdate('unavailable'); } catch {}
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
  say('🚀 Nexus Assistant iniciado.');
}

boot().catch(async err => {
  await serverAlert('No se pudo iniciar NEXUS', err);
  console.error('❌ Inicio cancelado:', err.message);
  process.exit(1);
});
