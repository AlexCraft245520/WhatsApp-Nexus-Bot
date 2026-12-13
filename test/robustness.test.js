import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

process.env.NEXUS_OWNER ||= '12345678';

const { config } = await import('../config.js');
const { firebaseStatus } = await import('../src/db/firebase.js');
const { shouldDisplayQr, normalizePairingNumber, isValidPairingNumber, getBrowserIdentity, getReconnectDelay, clampPresenceIdleMs } = await import('../src/services/auth.js');
const { findMediaDescriptor, validateMediaDescriptor } = await import('../src/services/media.js');
const { createDailyBudget } = await import('../src/services/ai-budget.js');
const { encodeMorse, decodeMorse, translateMorse } = await import('../src/services/morse.js');
const { buildGeminiInlineParts, buildOpenAiImageContent } = await import('../src/ai/assistant.js');

test('configuración de autenticación válida', () => {
  assert.ok(['qr', 'pairing', 'both'].includes(config.authMode));
  assert.match(config.owner, /^\d{8,}$/);
  assert.equal(Object.hasOwn(config, 'pairing'), false);
  assert.ok(!config.pairingCode || /^[A-Za-z0-9]{8}$/.test(config.pairingCode));
  assert.equal(config.storeContent, process.env.NEXUS_STORE_CONTENT === 'true');
  assert.equal(config.name, 'Nexus Assistant');
  assert.equal(config.ownerNameFallback, process.env.NEXUS_OWNER_NAME || 'Alexander');
  assert.ok(config.ai.maxMediaBytes <= 15 * 1024 * 1024);
  assert.ok(config.ai.maxVideoSeconds <= 60);
  assert.ok(config.ai.dailyLimit <= 1000);
});

test('modo both muestra un QR una vez y conserva el código telefónico', () => {
  assert.equal(shouldDisplayQr('both', false), true);
  assert.equal(shouldDisplayQr('both', true), false);
  assert.equal(shouldDisplayQr('qr', false), true);
  assert.equal(shouldDisplayQr('pairing', false), false);
  assert.equal(normalizePairingNumber('+1 (415) 555-2671'), '14155552671');
  assert.equal(isValidPairingNumber('14155552671'), true);
  assert.equal(isValidPairingNumber('00000000'), false);
});

test('el pairing usa una identidad de navegador aceptada por WhatsApp', () => {
  const browser = getBrowserIdentity('both', '3.5.0');
  assert.deepEqual(browser, ['Mac OS', 'Chrome', '3.5.0']);
  assert.equal(`${browser[1]} (${browser[0]})`, 'Chrome (Mac OS)');
  assert.deepEqual(getBrowserIdentity('qr', '3.5.0'), ['Nexus Assistant', 'Chrome', '3.5.0']);
});

test('el reinicio esperado del pairing deja tiempo para persistir credenciales', () => {
  assert.equal(getReconnectDelay(515, 1), 1500);
  assert.equal(getReconnectDelay(515, 2), 3000);
  assert.equal(getReconnectDelay(408, 1), 5000);
});

test('presencia activa se limita a una ventana de 15 a 60 segundos', () => {
  assert.equal(clampPresenceIdleMs(undefined), 30000);
  assert.equal(clampPresenceIdleMs(1000), 15000);
  assert.equal(clampPresenceIdleMs(45000), 45000);
  assert.equal(clampPresenceIdleMs(120000), 60000);
});

test('multimedia acepta imágenes/stickers y rechaza formatos, peso o duración excesivos', () => {
  const image = findMediaDescriptor({ message: { imageMessage: { mimetype: 'image/jpeg', fileLength: '1024' } } });
  assert.equal(image.label, 'imagen');
  assert.equal(validateMediaDescriptor(image, { maxBytes: 1024 * 1024, maxVideoSeconds: 30 }).ok, true);

  const sticker = findMediaDescriptor({ message: { stickerMessage: { fileLength: '512' } } });
  assert.equal(sticker.mimeType, 'image/webp');

  const audioSticker = findMediaDescriptor({ message: { audioStickerMessage: { message: { stickerMessage: {
    fileLength: '500', audioMessage: { mimetype: 'audio/ogg; codecs=opus', fileLength: '500', seconds: 2 },
  } } } } });
  assert.equal(audioSticker.label, 'sticker con audio');
  assert.equal(audioSticker.parts.length, 2);
  assert.equal(validateMediaDescriptor(audioSticker, { maxBytes: 1024, maxVideoSeconds: 30 }).ok, true);

  const large = { ...image, size: 2 * 1024 * 1024 };
  assert.match(validateMediaDescriptor(large, { maxBytes: 1024 * 1024, maxVideoSeconds: 30 }).reason, /excede/);

  const video = { ...image, downloadType: 'video', mimeType: 'video/mp4', seconds: 31 };
  assert.match(validateMediaDescriptor(video, { maxBytes: 8 * 1024 * 1024, maxVideoSeconds: 30 }).reason, /máximo/);

  const unsupported = { ...image, mimeType: 'application/zip' };
  assert.equal(validateMediaDescriptor(unsupported, { maxBytes: 1024 * 1024, maxVideoSeconds: 30 }).ok, false);
});

test('payload Gemini conserva imagen y audio de un sticker sonoro como dos partes', () => {
  const parts = buildGeminiInlineParts([
    { mimeType: 'image/webp', buffer: Buffer.from('sticker') },
    { mimeType: 'audio/ogg', buffer: Buffer.from('sound') },
  ]);
  assert.equal(parts.length, 2);
  assert.equal(parts[0].inlineData.mimeType, 'image/webp');
  assert.equal(Buffer.from(parts[0].inlineData.data, 'base64').toString(), 'sticker');
  assert.equal(parts[1].inlineData.mimeType, 'audio/ogg');
  assert.equal(Buffer.from(parts[1].inlineData.data, 'base64').toString(), 'sound');
});

test('fallback OpenAI-compatible empaqueta el adjunto de imagen como data URL', () => {
  const content = buildOpenAiImageContent('Describe la imagen', {
    mimeType: 'image/jpeg',
    buffer: Buffer.from('pixel-data'),
  });
  assert.equal(content[0].text, 'Describe la imagen');
  assert.equal(content[1].image_url.url, `data:image/jpeg;base64,${Buffer.from('pixel-data').toString('base64')}`);
});

test('presupuesto IA limita cuota global y por usuario y se reinicia por día', () => {
  let stored;
  const consume = createDailyBudget({
    totalLimit: 3,
    perSenderLimit: 2,
    initialState: { day: '2026-12-13', total: 0, senders: {} },
    persist: next => { stored = next; return true; },
  });
  const dayOne = Date.parse('2026-12-13T10:00:00Z');
  assert.equal(consume('user-a', dayOne).allowed, true);
  assert.equal(consume('user-a', dayOne).allowed, true);
  assert.deepEqual(consume('user-a', dayOne), { allowed: false, reason: 'sender' });
  assert.equal(consume('user-b', dayOne).allowed, true);
  assert.deepEqual(consume('user-c', dayOne), { allowed: false, reason: 'global' });
  assert.equal(consume('user-a', dayOne + 86400000).allowed, true);
  assert.equal(stored.day, '2026-12-14');
});

test('Morse codifica y decodifica letras, números y separadores', () => {
  assert.equal(encodeMorse('SOS 2'), '... --- ... / ..---');
  assert.equal(decodeMorse('... --- ... / ..---'), 'SOS 2');
  assert.deepEqual(translateMorse('HOLA'), { direction: 'encode', text: '.... --- .-.. .-' });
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
  assert.match(template, /owner:\s*process\.env\.NEXUS_OWNER\s*\|\|\s*''/);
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
