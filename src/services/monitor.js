import os from 'node:os';
import { config } from '../../config.js';
import { ownerNotice, isWhatsAppConnected } from './notify.js';
import { event, firebaseReady, firebaseStatus } from '../db/firebase.js';
import { aiProviderStatus } from '../ai/assistant.js';
import { warn, say } from './log.js';

let lastLoopBeat = Date.now();
export const touch = () => { lastLoopBeat = Date.now(); };

// Monitor completamente interno: no abre puertos ni crea un servidor HTTP.
export function monitor() {
  say('🩺 Monitor interno activado; no se abre ningún puerto.');
  const timer = setInterval(async () => {
    try {
      const providers = aiProviderStatus();
      const activeProviders = Object.entries(providers).filter(([, active]) => active).map(([name]) => name);
      const mem = process.memoryUsage();
      const freeMemory = os.freemem();
      const uptime = Math.floor(process.uptime());
      const firebase = firebaseStatus();
      const text = [
        '💚 *NEXUS · REPORTE DE ESTADO*', '',
        `📡 WhatsApp: ${isWhatsAppConnected() ? '🟢 conectado' : '🔴 desconectado'}`,
        `🔥 Firestore: ${firebase.firestoreReady ? '🟢 conectado' : (firebase.enabled ? '🔴 no disponible' : '⚪ desactivado')}`,
        `📡 Realtime DB: ${firebase.realtimeDatabaseReady ? '🟢 conectado' : (firebase.enabled ? '🔴 no disponible' : '⚪ desactivado')}`,
        `🧠 IA configuradas: ${activeProviders.length ? activeProviders.join(' → ') : 'ninguna'}`,
        `⏱️ Tiempo activo: ${Math.floor(uptime / 3600)} h ${Math.floor((uptime % 3600) / 60)} min`,
        `💾 RAM del proceso: ${Math.round(mem.rss / 1024 / 1024)} MB`,
        `🖥️ Memoria libre del host: ${Math.round(freeMemory / 1024 / 1024)} MB`,
        `🕒 Fecha: ${new Date().toLocaleString('es-EC', { timeZone: config.timezone })}`,
      ].join('\n');
      await ownerNotice(text);
      await event('heartbeat', { whatsapp: isWhatsAppConnected(), firebase: firebaseReady(), providers: activeProviders, uptime, memoryRss: mem.rss, lastLoopBeat });
    } catch (error) { warn('Error en el monitor interno:', error.message); }
  }, config.heartbeatMs);
  timer.unref();
  return timer;
}
