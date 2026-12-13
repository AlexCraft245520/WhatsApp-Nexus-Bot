import { normalizeMessageContent } from '@whiskeysockets/baileys';
import { config } from '../../config.js';
import { answer, answerMedia } from '../ai/assistant.js';
import {
  setting, setSetting, muted, setMuted, absenceAt, setAbsence,
  ownerActivity, lastOwnerActivity, saveIncoming, reminder, reminders,
  doneReminder, event, remember, forgetMemory,
} from '../db/firebase.js';
import { aiFailure, ownerNotice, isWhatsAppConnected } from '../services/notify.js';
import { touch } from '../services/monitor.js';
import { warn } from '../services/log.js';
import { firebaseStatus } from '../db/firebase.js';
import { aiProviderStatus } from '../ai/assistant.js';
import { downloadMediaBuffers, findMediaDescriptor, validateMediaDescriptor } from '../services/media.js';
import { translateMorse } from '../services/morse.js';

const seen = new Map();
const rateWindows = new Map();

function isRateLimited(senderNumber) {
  const rateLimit = config.rateLimit || {};
  if (!rateLimit.enabled) return false;
  const now = Date.now();
  const windowMs = Math.max(1000, Number(rateLimit.windowMs) || 60000);
  const maxMessages = Math.max(1, Number(rateLimit.maxMessages) || 20);
  const state = rateWindows.get(senderNumber);
  if (!state || now - state.startedAt >= windowMs) {
    rateWindows.set(senderNumber, { startedAt: now, count: 1 });
    return false;
  }
  state.count += 1;
  if (rateWindows.size > 5000) {
    for (const [key, value] of rateWindows) {
      if (now - value.startedAt >= windowMs) rateWindows.delete(key);
    }
  }
  return state.count > maxMessages;
}

const groupMetadataCache = new Map();
const normalizeGroupName = value => String(value || '')
  .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  .trim().toLocaleLowerCase();

async function isGroupDisabled(sock, jid) {
  if (!jid?.endsWith('@g.us')) return false;
  const groups = config.groups || {};
  if (groups.enabled === false) return true;

  const id = jid.trim();
  const disabledIds = new Set((groups.disabledIds || []).map(value => String(value).trim()));
  if (disabledIds.has(id)) return true;

  const disabledNames = new Set((groups.disabledNames || []).map(normalizeGroupName));
  if (!disabledNames.size) return false;

  const now = Date.now();
  const cached = groupMetadataCache.get(id);
  let subject = cached && cached.expiresAt > now ? cached.subject : '';
  if (!subject) {
    try {
      const metadata = await sock.groupMetadata(id);
      subject = metadata?.subject || '';
      groupMetadataCache.set(id, {
        subject,
        expiresAt: now + Math.max(10000, Number(groups.metadataCacheMs) || 300000),
      });
      if (groupMetadataCache.size > 500) {
        for (const [key, value] of groupMetadataCache) {
          if (value.expiresAt <= now) groupMetadataCache.delete(key);
        }
      }
    } catch (err) {
      warn(`No se pudo consultar el nombre del grupo ${id}; se bloquea temporalmente por seguridad porque hay exclusiones por nombre configuradas.`, err.message);
      return true;
    }
  }
  return disabledNames.has(normalizeGroupName(subject));
}

const ownerJid = () => `${config.owner}@s.whatsapp.net`;
const clean = value => String(value || '').replace(/\u0000/g, '').trim().slice(0, 5000);
const commandEmoji = {
  on: '🟢', off: '🔴', status: '📊', mute: '🔕', unmute: '🔔',
  mantenimiento: '🧰', stats: '📈', pendientes: '📬', resuelto: '☑️', idgrupo: '🆔',
  recordatorio: '📝', clima: '🌦️', ayuda: '💡', ping: '🏓', hora: '🕒', olvidar: '🧹', grupo: '👥', morse: '📡', feedback: '💭',
};

export function rememberContact(contact) {
  if (!contact?.id) return;
  contacts.set(contact.id, contact);
}
const contacts = new Map();
export function getOwnerName(sock) {
  const contact = contacts.get(ownerJid()) || sock.store?.contacts?.[ownerJid()];
  return config.ownerNameFallback || contact?.name || contact?.notify || contact?.verifiedName || sock.user?.name || sock.user?.verifiedName || 'el propietario';
}

export async function handle(sock, message) {
  touch();
  if (!message?.message) return;
  const jid = message.key?.remoteJid;
  if (!jid || jid === 'status@broadcast' || jid.endsWith('@newsletter')) return;

  // Los grupos deshabilitados se filtran antes de comandos, recordatorios o IA.
  // Así NEXUS no interactúa en grupos excluidos ni accidentalmente ejecuta comandos allí.
  if (jid.endsWith('@g.us') && await isGroupDisabled(sock, jid)) return;

  const fromMe = Boolean(message.key.fromMe);
  const sender = fromMe ? ownerJid() : (message.key.participant || jid);
  const senderNumber = sender.split('@')[0].replace(/\D/g, '');
  const isOwner = senderNumber === config.owner;
  const content = normalizeMessageContent(message.message) || message.message;
  const mediaDescriptor = findMediaDescriptor(message);
  const raw = content.conversation
    || content.extendedTextMessage?.text
    || content.imageMessage?.caption
    || content.videoMessage?.caption
    || content.documentMessage?.caption
    || content.audioMessage?.caption
    || '';
  const text = clean(raw);

  // Registrar la actividad real del propietario: mensajes propios enviados a cualquier chat.
  if (fromMe) {
    const timestamp = Number(message.messageTimestamp || 0) * 1000;
    await ownerActivity(timestamp > 0 ? timestamp : Date.now());
    if (!text.startsWith(config.prefix)) return;
  }
  if (!text && !mediaDescriptor) return;

  if (!isOwner && isRateLimited(senderNumber)) {
    try { await sock.sendMessage(jid, { react: { text: '⏳', key: message.key } }); } catch {}
    return;
  }

  const messageId = message.key.id || `${Date.now()}`;
  if (seen.has(messageId)) return;
  seen.set(messageId, Date.now());
  if (seen.size > 3000) {
    const cutoff = Date.now() - 10 * 60 * 1000;
    for (const [id, time] of seen) if (time < cutoff) seen.delete(id);
    if (seen.size > 5000) seen.clear();
  }

  const react = async emoji => {
    try { await sock.sendMessage(jid, { react: { text: emoji, key: message.key } }); }
    catch (err) { warn('No se pudo enviar reacción:', err.message); }
  };
  const reply = async content => sock.sendMessage(jid, { text: content }, { quoted: message });

  try {
    await saveIncoming(jid, senderNumber, text || `[Adjunto: ${mediaDescriptor?.label || 'archivo'}]`, messageId);
    await event('message_received', { jid, sender: senderNumber, fromMe });
  } catch (err) { warn('No se pudo guardar mensaje:', err.message); }

  if (isOwner && !fromMe) await ownerActivity();

  if (text.startsWith(config.prefix)) {
    const [rawCommand = '', ...parts] = text.slice(config.prefix.length).trim().split(/\s+/);
    const command = rawCommand.toLowerCase();
    const arg = parts.join(' ');
    const adminCommands = ['on', 'off', 'status', 'mute', 'unmute', 'mantenimiento', 'stats', 'pendientes', 'resuelto', 'idgrupo', 'grupo'];
    const knownCommands = [...adminCommands, 'recordatorio', 'clima', 'ayuda', 'ping', 'hora', 'olvidar', 'morse', 'feedback'];
    if (!knownCommands.includes(command)) { await react('❌'); return; }
    if (adminCommands.includes(command) && !isOwner) { await react('❌'); return; }

    const successReaction = async () => {
      await react(commandEmoji[command]);
      try { await event('command_executed', { command, actor: senderNumber, jid }); }
      catch (err) { warn('No se pudo registrar el comando:', err.message); }
    };
    try {
      if (command === 'on' || command === 'off') {
        await setSetting('enabled', command === 'on');
        await successReaction();
        await reply(command === 'on' ? '🟢 *NEXUS activado.*' : '🔴 *NEXUS pausado.*');
        return;
      }
      if (command === 'status') {
        const enabled = await setting('enabled', true);
        const maintenance = await setting('maintenance', config.maintenanceDefault);
        const last = await lastOwnerActivity();
        const elapsed = last ? Math.max(0, Math.floor((Date.now() - last) / 60000)) : null;
        await successReaction();
        const firebase = firebaseStatus();
        const providers = Object.entries(aiProviderStatus()).filter(([, configured]) => configured).map(([name]) => name);
        const firebaseLabel = !firebase.enabled
          ? '⚪ desactivado'
          : `Firestore ${firebase.firestoreReady ? '🟢' : '🔴'} · Realtime DB ${firebase.realtimeDatabaseReady ? '🟢' : '🔴'}`;
        await reply(`📊 *NEXUS STATUS*\n\n${enabled ? '🟢 Activo' : '🔴 Pausado'}\n${maintenance ? '🧰 Mantenimiento activado' : '✨ Operativo'}\n📡 WhatsApp: ${isWhatsAppConnected() ? '🟢 conectado' : '🔴 desconectado'}\n🔥 Firebase: ${firebaseLabel}\n🧠 IA: ${providers.length ? providers.join(' → ') : 'ninguna configurada'}\n🕒 Último mensaje del propietario: ${elapsed === null ? 'sin registro' : `hace ${elapsed} minutos`}\n⏱️ Uptime: ${Math.floor(process.uptime() / 3600)} h`);
        return;
      }
      if (command === 'mute' || command === 'unmute') {
        await setMuted(jid, command === 'mute');
        await successReaction();
        await reply(command === 'mute' ? '🔕 *Este chat quedó silenciado.*' : '🔔 *Este chat volvió a estar activo.*');
        return;
      }
      if (command === 'mantenimiento') {
        const value = parts[0]?.toLowerCase();
        if (!['on', 'off'].includes(value)) throw new Error('Uso: .mantenimiento on/off');
        await setSetting('maintenance', value === 'on');
        await successReaction();
        await reply(`🧰 Modo mantenimiento ${value === 'on' ? 'activado' : 'desactivado'}.`);
        return;
      }
      if (command === 'idgrupo') {
        if (!jid.endsWith('@g.us')) throw new Error('Este comando solo funciona dentro de un grupo.');
        const metadata = await sock.groupMetadata(jid);
        await successReaction();
        await reply(`🆔 *DATOS DEL GRUPO*\nNombre: ${metadata.subject || 'Sin nombre'}\nID: ${jid}\n\nPuedes copiar el ID a config.js → groups.disabledIds o el nombre a groups.disabledNames.`);
        return;
      }
      if (command === 'grupo') {
        if (!jid.endsWith('@g.us')) throw new Error('Este comando solo funciona dentro de un grupo.');
        const action = parts[0]?.toLowerCase();
        if (!['abrir', 'cerrar'].includes(action)) throw new Error('Uso: .grupo abrir o .grupo cerrar');
        await sock.groupSettingUpdate(jid, action === 'abrir' ? 'not_announcement' : 'announcement');
        await successReaction();
        await reply(action === 'abrir'
          ? '👥 *Grupo abierto.* Todos los participantes pueden enviar mensajes.'
          : '🔒 *Grupo cerrado.* Solo los administradores pueden enviar mensajes.');
        return;
      }
      if (command === 'stats') {
        const memory = process.memoryUsage();
        await successReaction();
        await reply(`📈 *NEXUS STATS*\n⏱️ Uptime: ${Math.floor(process.uptime() / 3600)} h\n💾 RAM: ${Math.round(memory.rss / 1024 / 1024)} MB\n🧠 Memoria conversacional: habilitada`);
        return;
      }
      if (command === 'recordatorio') {
        if (!arg) throw new Error('Escribe el texto después de .recordatorio');
        const id = await reminder(senderNumber, jid, arg);
        await ownerNotice(`📝 *NUEVO RECORDATORIO PARA EL PROPIETARIO*\n\n${arg}\n\n👤 ${senderNumber}\n🆔 ${id}`);
        await successReaction();
        await reply('📨 Tu mensaje quedó guardado y se le notificó al propietario.');
        return;
      }
      if (command === 'pendientes') {
        const items = await reminders();
        await successReaction();
        await reply(items.length ? items.map(item => `• ${item.text}\nID: ${item.id}`).join('\n\n') : '✨ No hay mensajes pendientes.');
        return;
      }
      if (command === 'resuelto') {
        if (!parts[0]) throw new Error('Uso: .resuelto ID');
        await doneReminder(parts[0]);
        await successReaction();
        await reply('☑️ Recordatorio marcado como resuelto.');
        return;
      }
      if (command === 'ayuda') {
        await successReaction();
        await reply('✨ *Nexus Assistant*\n🏓 .ping\n🕒 .hora\n📡 .morse texto o código\n💭 .feedback comentario\n🧹 .olvidar\n📝 .recordatorio tu mensaje\n🌦️ .clima ciudad\n🖼️ Envía una imagen, sticker, audio, PDF/texto o video breve para analizarlo.\n\nLos comandos administrativos están reservados al propietario.');
        return;
      }
      if (command === 'olvidar') {
        await forgetMemory(senderNumber);
        await successReaction();
        await reply('🧹 *Memoria borrada.* Olvidé el contexto conversacional asociado a este número.');
        return;
      }
      if (command === 'morse') {
        if (!arg) throw new Error('Uso: .morse texto o .morse ... --- ...');
        const result = translateMorse(arg);
        await successReaction();
        await reply(`📡 *Morse ${result.direction === 'decode' ? 'decodificado' : 'codificado'}*\n${result.text}`);
        return;
      }
      if (command === 'feedback') {
        if (!arg) throw new Error('Uso: .feedback comentario o sugerencia');
        await event('user_feedback', { actor: senderNumber, jid, feedback: arg.slice(0, 1000) });
        await ownerNotice(`💭 *FEEDBACK DE NEXUS*\n\n${arg.slice(0, 1000)}\n\n👤 ${senderNumber}\n🆔 ${jid}`);
        await successReaction();
        await reply('💭 Gracias, envié tu comentario al propietario.');
        return;
      }
      if (command === 'ping') {
        await successReaction();
        await reply(`🏓 *Pong*\n🟢 NEXUS activo desde hace ${Math.floor(process.uptime() / 60)} minutos.`);
        return;
      }
      if (command === 'hora') {
        await successReaction();
        await reply(`🕒 *Hora local*\n${new Date().toLocaleString('es-EC', { timeZone: config.timezone })}\n🌐 Zona: ${config.timezone}`);
        return;
      }
      if (command === 'clima') {
        if (!config.weatherKey || !arg) throw new Error('Completa config.weatherKey en config.js y escribe .clima ciudad');
        const url = `https://api.openweathermap.org/data/2.5/weather?q=${encodeURIComponent(arg)}&appid=${encodeURIComponent(config.weatherKey)}&units=metric&lang=es`;
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 12000);
        let data;
        try {
          const response = await fetch(url, { signal: controller.signal });
          data = await response.json();
          if (!response.ok) throw new Error(data.message || `HTTP ${response.status}`);
        } finally { clearTimeout(timeout); }
        await successReaction();
        await reply(`🌦️ *${data.name}*\n${data.weather?.[0]?.description || 'Sin descripción'}\n🌡️ ${Math.round(data.main.temp)}°C\n💧 Humedad: ${data.main.humidity}%`);
        return;
      }
    } catch (err) {
      await react('❌');
      await reply('⚠️ No se pudo ejecutar el comando. Revisa su sintaxis o la configuración.');
      try { await event('command_error', { command, error: err.message }); } catch {}
      return;
    }
  }

  if (!(await setting('enabled', true)) || await setting('maintenance', config.maintenanceDefault)) return;
  if (config.mode === 'private' && jid.endsWith('@g.us')) return;
  if (await muted(jid)) return;

  const lastActivity = await lastOwnerActivity();
  const inactiveFor = lastActivity ? Date.now() - lastActivity : 0;
  const previousAbsenceNotice = await absenceAt(jid);
  if (inactiveFor >= config.inactiveMs && Date.now() - previousAbsenceNotice >= config.absenceMs) {
    const ownerName = getOwnerName(sock);
    const absenceMessage = `👋✨ ¡Hola! En este momento *${ownerName} no está disponible*.\n\nSoy *${config.name}*, su asistente de inteligencia artificial. 🤖💙\n\nPuedes dejarle un mensaje con:\n📝 .recordatorio tu mensaje\n\n¡Cuéntame qué necesitas! 🌟`;
    await reply(absenceMessage);
    try { await remember(senderNumber, 'user', text); await remember(senderNumber, 'assistant', absenceMessage); }
    catch (err) { warn('No se pudo guardar el contexto del aviso de ausencia:', err.message); }
    await setAbsence(jid, Date.now());
    await event('absence_sent', { jid });
    return;
  }

  if (mediaDescriptor) {
    const validation = validateMediaDescriptor(mediaDescriptor, {
      maxBytes: config.ai.maxMediaBytes,
      maxVideoSeconds: config.ai.maxVideoSeconds,
    });
    if (!validation.ok) {
      await reply(`⚠️ ${validation.reason}`);
      return;
    }
    try {
      const attachments = await downloadMediaBuffers(mediaDescriptor, config.ai.maxMediaBytes);
      const response = await answerMedia(senderNumber, text, { ...mediaDescriptor, attachments }, getOwnerName(sock));
      await reply(response);
      await event('assistant_media_reply', { jid, type: mediaDescriptor.label, mimeType: mediaDescriptor.mimeType });
    } catch (err) {
      if (err.code === 'AI_BUDGET_LIMIT') {
        await reply(`⏳ ${err.message}`);
        return;
      }
      if (err.code === 'AI_MEDIA_UNCONFIGURED') {
        await reply(`⚠️ ${err.message}`);
        return;
      }
      if (err.message === 'MEDIA_TOO_LARGE') {
        await reply(`⚠️ El archivo supera el límite de ${Math.floor(config.ai.maxMediaBytes / 1024 / 1024)} MB.`);
        return;
      }
      if (err.message === 'EMPTY_MEDIA') {
        await reply('⚠️ No pude leer contenido del archivo adjunto.');
        return;
      }
      warn(`No se pudo analizar el archivo del chat ${jid}:`, err.message);
      await reply('⚠️ No pude analizar el adjunto. Prueba con un archivo más corto o ligero; si continúa, el propietario debe revisar el proveedor multimodal.');
      await aiFailure(jid, err.details || [err.message]);
    }
    return;
  }

  try {
    const response = await answer(senderNumber, text, getOwnerName(sock));
    await reply(response);
    await event('assistant_reply', { jid });
  } catch (err) {
    if (err.code === 'AI_BUDGET_LIMIT') {
      await reply(`⏳ ${err.message}`);
      return;
    }
    warn(`No se pudo responder al chat ${jid}; se notificará al propietario.`);
    await reply('⚠️ No pude generar una respuesta ahora. Inténtalo más tarde.');
    await aiFailure(jid, err.details || []);
  }
}
