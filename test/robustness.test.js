import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

process.env.NEXUS_OWNER ||= '12345678';
process.env.NEXUS_PAIRING ||= process.env.NEXUS_OWNER;

const { config } = await import('../config.js');
const { firebaseStatus } = await import('../src/db/firebase.js');
const { shouldDisplayQr, normalizePairingNumber, isValidPairingNumber, getBrowserIdentity, getReconnectDelay } = await import('../src/services/auth.js');

test('configuración de autenticación válida', () => {
  assert.ok(['qr', 'pairing', 'both'].includes(config.authMode));
  assert.match(config.owner, /^\d{8,}$/);
  assert.match(config.pairing, /^\d{8,}$/);
  assert.ok(!config.pairingCode || /^[A-Za-z0-9]{8}$/.test(config.pairingCode));
  assert.equal(config.storeContent, process.env.NEXUS_STORE_CONTENT === 'true');
});

test('modo both muestra un QR una vez y conserva el código telefónico', () => {
  assert.equal(shouldDisplayQr('both', false), true);
  assert.equal(shouldDisplayQr('both', true), false);
  assert.equal(shouldDisplayQr('qr', false), true);
  assert.equal(shouldDisplayQr('pairing', false), false);
  assert.equal(normalizePairingNumber('+593 (99) 781-3372'), '593997813372');
  assert.equal(isValidPairingNumber('593997813372'), true);
  assert.equal(isValidPairingNumber('00000000'), false);
});

test('el pairing usa una identidad de navegador aceptada por WhatsApp', () => {
  const browser = getBrowserIdentity('both', '3.4.2');
  assert.deepEqual(browser, ['Mac OS', 'Chrome', '3.4.2']);
  assert.equal(`${browser[1]} (${browser[0]})`, 'Chrome (Mac OS)');
  assert.deepEqual(getBrowserIdentity('qr', '3.4.2'), ['NEXUS Assistant', 'Chrome', '3.4.2']);
});

test('el reinicio esperado del pairing deja tiempo para persistir credenciales', () => {
  assert.equal(getReconnectDelay(515, 1), 1500);
  assert.equal(getReconnectDelay(515, 2), 3000);
  assert.equal(getReconnectDelay(408, 1), 5000);
});

test('límite anti-spam está correctamente definido', () => {
  assert.equal(typeof config.rateLimit.enabled, 'boolean');
  assert.ok(config.rateLimit.windowMs >= 1000);
  assert.ok(config.rateLimit.maxMessages >= 1);
});

test('plantilla segura y datos locales están preparados para Git', () => {
  const gitignore = fs.readFileSync('.gitignore', 'utf8');
  const template = fs.readFileSync('config.js', 'utf8');
  assert.doesNotMatch(template, /private_key["']?\s*:/i);
  assert.doesNotMatch(template, /BEGIN PRIVATE KEY/i);
  assert.doesNotMatch(template, /(AIza[0-9A-Za-z_-]{20,}|sk-[0A-Za-z_-]{20,})/);
  assert.match(gitignore, /\/firebase-service-account\.json/);
  assert.match(gitignore, /\/session\//);
  assert.match(gitignore, /\/data\//);
});

test('estado de Firebase distingue Firestore de Realtime Database', () => {
  const status = firebaseStatus();
  assert.equal(typeof status.enabled, 'boolean');
  assert.equal(typeof status.firestoreReady, 'boolean');
  assert.equal(typeof status.realtimeDatabaseReady, 'boolean');
  assert.equal(config.firebase.databaseURL, 'https://nexus-whatsapp-assistant-default-rtdb.firebaseio.com');
});

test('reglas Firebase mantienen bloqueado el acceso de clientes', () => {
  const realtimeRules = JSON.parse(fs.readFileSync('database.rules.json', 'utf8'));
  const firestoreRules = fs.readFileSync('firestore.rules', 'utf8');
  const firebaseConfig = JSON.parse(fs.readFileSync('firebase.json', 'utf8'));
  const firebaseProject = JSON.parse(fs.readFileSync('.firebaserc', 'utf8'));
  assert.equal(realtimeRules.rules['.read'], false);
  assert.equal(realtimeRules.rules['.write'], false);
  assert.match(firestoreRules, /allow read, write: if false;/);
  assert.equal(firebaseConfig.database.rules, 'database.rules.json');
  assert.equal(firebaseConfig.firestore.rules, 'firestore.rules');
  assert.equal(firebaseProject.projects.default, 'nexus-whatsapp-assistant');
  assert.equal(config.firebase.projectId, 'nexus-whatsapp-assistant');
});
