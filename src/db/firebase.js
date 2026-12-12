import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { config } from '../../config.js';
import { warn, say } from '../services/log.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const dataDir = path.join(root, 'data');
const localFile = path.join(dataDir, 'nexus-local.json');
fs.mkdirSync(dataDir, { recursive: true });

const initial = {
  settings: { enabled: true, maintenance: config.maintenanceDefault },
  muted: {}, absence: {}, ownerLastActivity: Date.now(),
  users: {}, reminders: [], events: [],
};
let local = initial;
try {
  if (fs.existsSync(localFile)) local = { ...initial, ...JSON.parse(fs.readFileSync(localFile, 'utf8')) };
} catch (error) { warn('No se pudo leer data/nexus-local.json; se iniciará una base local nueva:', error.message); }
function persist() {
  try {
    const temp = `${localFile}.tmp`;
    fs.writeFileSync(temp, JSON.stringify(local, null, 2));
    fs.renameSync(temp, localFile);
  } catch (error) { warn('No se pudo guardar la base local:', error.message); }
}
const key = value => Buffer.from(String(value)).toString('base64url');
let rt = null;
let store = null;
let firebaseError = null;
let firestoreError = null;
let realtimeDatabaseError = null;
let FieldValue = null;
let firebaseApp = null;

export async function initializeFirebase() {
  if (!config.firebase.enabled) {
    say('Firebase desactivado: NEXUS utilizará almacenamiento local persistente.');
    return false;
  }
  try {
    const accountPath = path.resolve(root, config.firebase.serviceAccountPath || './firebase-service-account.json');
    if (!fs.existsSync(accountPath)) throw new Error(`No existe la cuenta de servicio: ${accountPath}`);
    const [{ initializeApp, getApps, cert }, database, firestore] = await Promise.all([
      import('firebase-admin/app'), import('firebase-admin/database'), import('firebase-admin/firestore'),
    ]);
    const serviceAccount = JSON.parse(fs.readFileSync(accountPath, 'utf8'));
    if (serviceAccount.type !== 'service_account' || !serviceAccount.client_email || !serviceAccount.private_key || !serviceAccount.project_id) {
      throw new Error('El archivo de cuenta de servicio no contiene los campos requeridos. Descarga un JSON nuevo desde Google Cloud.');
    }
    if (config.firebase.projectId && serviceAccount.project_id !== config.firebase.projectId) {
      throw new Error(`La cuenta de servicio pertenece a ${serviceAccount.project_id}, pero la configuración indica ${config.firebase.projectId}.`);
    }
    firebaseApp = getApps()[0] || initializeApp({
      credential: cert(serviceAccount),
      projectId: config.firebase.projectId || serviceAccount.project_id,
      ...(config.firebase.databaseURL ? { databaseURL: config.firebase.databaseURL } : {}),
    });
    store = firestore.getFirestore(firebaseApp);
    FieldValue = firestore.FieldValue;
    try {
      await store.collection('_nexus_health').doc('connection').get();
      firestoreError = null;
      say('Cloud Firestore conectado.');
    } catch (error) {
      firestoreError = error;
      store = null;
      warn('Cloud Firestore no está disponible; se conservará el almacenamiento local para sus operaciones:', error.message);
    }

    if (config.firebase.databaseURL) {
      try {
        rt = database.getDatabase(firebaseApp);
        await rt.ref('nexus').get();
        realtimeDatabaseError = null;
        say('Firebase Realtime Database conectado.');
      } catch (error) {
        realtimeDatabaseError = error;
        rt = null;
        warn('Realtime Database no está disponible; se conservará el almacenamiento local para sus operaciones:', error.message);
      }
    } else {
      realtimeDatabaseError = new Error('Falta FIREBASE_DATABASE_URL; Realtime Database no se inicializó.');
      warn('Falta FIREBASE_DATABASE_URL; Firestore puede funcionar, pero Realtime Database usará el almacenamiento local.');
    }

    firebaseError = firestoreError && realtimeDatabaseError
      ? new Error('Firestore y Realtime Database no están disponibles.')
      : null;
    return firebaseReady();
  } catch (error) {
    firebaseError = error;
    firestoreError = error;
    realtimeDatabaseError = error;
    rt = null;
    store = null;
    warn('Firebase Admin no pudo inicializarse; NEXUS continuará con almacenamiento local:', error.message);
    return false;
  }
}

export const firebaseReady = () => Boolean(rt || store);
export const firebaseStatus = () => ({
  ready: firebaseReady(),
  enabled: Boolean(config.firebase.enabled),
  firestoreReady: Boolean(store),
  realtimeDatabaseReady: Boolean(rt),
  error: firebaseError?.message || null,
  firestoreError: firestoreError?.message || null,
  realtimeDatabaseError: realtimeDatabaseError?.message || null,
});
// Alias de compatibilidad; nunca bloquea el arranque.
export async function assertFirebase() { return initializeFirebase(); }

async function remote(operation, fallback) {
  try { return await operation(); }
  catch (error) {
    firebaseError = error;
    warn('Firebase no respondió; se utilizará almacenamiento local para esta operación:', error.message);
    return typeof fallback === 'function' ? fallback() : fallback;
  }
}

export async function setting(name, fallback) {
  const localValue = local.settings?.[name] ?? fallback;
  if (!rt) return localValue;
  return remote(async () => {
    const snap = await rt.ref(`nexus/settings/${name}`).get();
    return snap.exists() ? snap.val() : localValue;
  }, localValue);
}
export async function setSetting(name, value) {
  local.settings ||= {}; local.settings[name] = value; persist();
  if (rt) await remote(() => rt.ref(`nexus/settings/${name}`).set(value));
}
export async function muted(jid) {
  const localValue = Boolean(local.muted?.[key(jid)]);
  if (!rt) return localValue;
  return remote(async () => Boolean((await rt.ref(`nexus/muted/${key(jid)}`).get()).val()), localValue);
}
export async function setMuted(jid, value) {
  local.muted ||= {}; local.muted[key(jid)] = Boolean(value); persist();
  if (rt) await remote(() => rt.ref(`nexus/muted/${key(jid)}`).set(Boolean(value)));
}
export async function absenceAt(jid) {
  const localValue = Number(local.absence?.[key(jid)] || 0);
  if (!rt) return localValue;
  return remote(async () => Number((await rt.ref(`nexus/absence/${key(jid)}`).get()).val() || 0), localValue);
}
export async function setAbsence(jid, timestamp) {
  local.absence ||= {}; local.absence[key(jid)] = timestamp; persist();
  if (rt) await remote(() => rt.ref(`nexus/absence/${key(jid)}`).set(timestamp));
}
export async function ownerActivity(timestamp = Date.now()) {
  local.ownerLastActivity = timestamp; persist();
  if (rt) await remote(() => rt.ref('nexus/owner/lastActivity').set(timestamp));
}
export async function initializeOwnerActivity() {
  if (!local.ownerLastActivity) { local.ownerLastActivity = Date.now(); persist(); }
  if (rt) await remote(async () => {
    const ref = rt.ref('nexus/owner/lastActivity');
    const snap = await ref.get();
    if (snap.exists()) local.ownerLastActivity = Number(snap.val());
    else await ref.set(local.ownerLastActivity);
    persist();
  });
}
export async function lastOwnerActivity() {
  if (!rt) return Number(local.ownerLastActivity || 0);
  return remote(async () => Number((await rt.ref('nexus/owner/lastActivity').get()).val() || local.ownerLastActivity || 0), Number(local.ownerLastActivity || 0));
}
export async function event(type, data = {}) {
  const record = { type, ...data, at: new Date().toISOString() };
  local.events ||= []; local.events.push(record); if (local.events.length > 1000) local.events.splice(0, local.events.length - 1000); persist();
  if (store) await remote(() => store.collection('nexus_events').add({ ...record, at: FieldValue.serverTimestamp() }));
}
export async function saveIncoming(jid, sender, text, messageId) {
  const userKey = key(sender);
  local.users ||= {}; local.users[userKey] ||= { messages: [], memory: [] };
  local.users[userKey].messages.push({ jid, sender, text: config.storeContent ? text : null, direction: sender === config.owner ? 'owner' : 'incoming', at: new Date().toISOString() });
  if (local.users[userKey].messages.length > 100) local.users[userKey].messages.splice(0, local.users[userKey].messages.length - 100);
  persist();
  if (store) await remote(() => store.collection('users').doc(userKey).collection('messages').doc(key(messageId || `${Date.now()}`)).set({ jid, sender, text: config.storeContent ? text : null, direction: sender === config.owner ? 'owner' : 'incoming', at: FieldValue.serverTimestamp() }));
}
export async function history(sender, limit = 16) {
  const userKey = key(sender);
  const localRows = (local.users?.[userKey]?.memory || []).slice(-limit).map(({ role, content }) => ({ role, content }));
  if (!store) return localRows;
  return remote(async () => {
    const snapshot = await store.collection('users').doc(userKey).collection('memory').orderBy('at', 'desc').limit(limit).get();
    const rows = snapshot.docs.reverse().map(doc => ({ role: doc.get('role'), content: doc.get('content') }));
    return rows.length ? rows : localRows;
  }, localRows);
}
export async function forgetMemory(sender) {
  const userKey = key(sender);
  if (local.users?.[userKey]) {
    local.users[userKey].memory = [];
    persist();
  }
  if (store) {
    await remote(async () => {
      const snapshot = await store.collection('users').doc(userKey).collection('memory').get();
      const batch = store.batch();
      snapshot.docs.forEach(doc => batch.delete(doc.ref));
      if (snapshot.docs.length) await batch.commit();
    });
  }
}
export async function remember(sender, role, content) {
  const userKey = key(sender);
  local.users ||= {}; local.users[userKey] ||= { messages: [], memory: [] };
  local.users[userKey].memory.push({ role, content, at: new Date().toISOString() });
  if (local.users[userKey].memory.length > 80) local.users[userKey].memory.splice(0, local.users[userKey].memory.length - 80);
  persist();
  if (store) await remote(() => store.collection('users').doc(userKey).collection('memory').add({ role, content, at: FieldValue.serverTimestamp() }));
}
export async function reminder(from, chat, text) {
  const id = `local-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const item = { id, from, chat, text, status: 'pending', at: new Date().toISOString() };
  local.reminders ||= []; local.reminders.push(item); persist();
  if (store) return remote(async () => {
    const doc = await store.collection('reminders').add({ from, chat, text, status: 'pending', at: FieldValue.serverTimestamp() });
    item.firebaseId = doc.id; persist(); return doc.id;
  }, id);
  return id;
}
export async function reminders() {
  const localItems = (local.reminders || []).filter(item => item.status === 'pending').slice(0, 25);
  if (!store) return localItems;
  return remote(async () => {
    const snapshot = await store.collection('reminders').where('status', '==', 'pending').limit(25).get();
    const rows = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
    return rows.length ? rows : localItems;
  }, localItems);
}
export async function doneReminder(id) {
  const item = (local.reminders || []).find(row => row.id === id || row.firebaseId === id);
  if (item) { item.status = 'done'; item.resolvedAt = new Date().toISOString(); persist(); }
  if (store) await remote(async () => {
    const ref = store.collection('reminders').doc(id);
    await ref.update({ status: 'done', resolvedAt: FieldValue.serverTimestamp() });
  });
  if (!item && !store) throw new Error('No existe ese recordatorio pendiente.');
}
