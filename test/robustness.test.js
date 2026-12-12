import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { config } from '../config.js';

test('configuración de autenticación válida', () => {
  assert.ok(['qr', 'pairing', 'both'].includes(config.authMode));
  assert.match(config.owner, /^\d{8,}$/);
  assert.match(config.pairing, /^\d{8,}$/);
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
