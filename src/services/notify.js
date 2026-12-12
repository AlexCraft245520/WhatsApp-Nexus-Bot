import { config } from '../../config.js';
import { event } from '../db/firebase.js';
let socket = null;
let connected = false;
export const setSock = value => { socket = value; };
export const setConnected = value => { connected = Boolean(value); };
export const isWhatsAppConnected = () => connected;
export async function ownerNotice(text) {
  try {
    if (socket && connected) await socket.sendMessage(`${config.owner}@s.whatsapp.net`, { text });
  } catch { /* La notificación no debe tumbar el proceso */ }
}
export async function aiFailure(chat, details = []) {
  await ownerNotice(`🚨 *NEXUS · ALERTA DE INTELIGENCIA ARTIFICIAL*\n\nNo pude generar una respuesta para: ${chat}\nNingún mensaje de error se envió a esa conversación.\n\n${details.slice(0, 3).join('\n').slice(0, 900)}`);
  await event('ai_all_providers_failed', { chat, providers: details.map(item => item.split(':')[0]) });
}
export async function serverAlert(title, err) {
  const message = String(err?.message || err || 'Error desconocido').slice(0, 500);
  await ownerNotice(`🛠️ *NEXUS · ALERTA DEL SERVIDOR*\n\n⚠️ ${title}\n🧾 ${message}\n🕒 ${new Date().toISOString()}`);
  await event('server_error', { title, error: message });
}
