import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { config } from '../config.js';
import { firebaseStatus } from '../src/db/firebase.js';

test('configuración de autenticación válida', () => {
  assert.ok(['qr', 'pairing', 'both'].includes(config.authMode));
  assert.match(config.owner, /^\d{8,}$/);
  assert.match(config.pairing, /^\d{8,}$/);
  assert.ok(!config.pairingCode || /^[A-Za-z0-9]{8}$/.test(config.pairingCode));
});

test('límite anti-spam está correctamente definido', () => {
  assert.equal(typeof config.rateLimit.enabled, 'boolean');
  assert.ok(config.rateLimit.windowMs >= 1000);
  assert.ok(config.rateLimit.maxMessages >= 1);
});

test('credenciales y datos locales están excluidos de Git', () => {
  const gitignore = fs.readFileSync('.gitignore', 'utf8');
  assert.match(gitignore, /\/config\.js/);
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
