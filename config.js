/**
 * NEXUS Assistant — configuración central.
 * Edita este archivo antes de iniciar el bot. No necesitas dotenv ni .env.
 * Mantén privadas las claves API y la cuenta de servicio de Firebase.
 */
export const config = {
  owner: process.env.NEXUS_OWNER || '', // Número internacional, solo dígitos
  pairing: process.env.NEXUS_PAIRING || process.env.NEXUS_OWNER || '', // Sin +, (), ni guiones
  pairingCode: process.env.NEXUS_PAIRING_CODE || '', // Opcional: exactamente 8 caracteres alfanuméricos
  authMode: process.env.NEXUS_AUTH_MODE || 'both', // 'qr', 'pairing' o 'both'
  name: 'NEXUS Assistant',
  ownerNameFallback: 'el propietario',
  prefix: '.',
  timezone: 'America/Guayaquil',
  mode: 'all', // 'all' o 'private'

  // Control de grupos de WhatsApp.
  // enabled:false = NEXUS no responde en ningún grupo.
  // disabledIds: pega aquí el JID del grupo, normalmente termina en @g.us.
  // disabledNames: nombres exactos de grupos; no distinguen mayúsculas/minúsculas
  // ni tildes. El nombre se consulta mediante groupMetadata de Baileys.
  groups: {
    enabled: true,
    disabledIds: [
      // '120363012345678901@g.us',
    ],
    disabledNames: [
      // 'Grupo de prueba',
    ],
    metadataCacheMs: 5 * 60 * 1000,
  },

  maintenanceDefault: false,
  inactiveMs: 5 * 60 * 60 * 1000,
  absenceMs: 24 * 60 * 60 * 1000,
  heartbeatMs: 5 * 60 * 60 * 1000,
  storeContent: process.env.NEXUS_STORE_CONTENT === 'true',
  logLevel: 'info',
  rateLimit: {
    enabled: true,
    windowMs: 60 * 1000,
    maxMessages: 20,
  },

  // Firebase se activa salvo que FIREBASE_ENABLED=false. La cuenta de servicio es local.
  firebase: {
    enabled: process.env.FIREBASE_ENABLED !== 'false',
    projectId: process.env.FIREBASE_PROJECT_ID || 'nexus-whatsapp-assistant',
    databaseURL: process.env.FIREBASE_DATABASE_URL || 'https://nexus-whatsapp-assistant-default-rtdb.firebaseio.com',
    serviceAccountPath: process.env.FIREBASE_SERVICE_ACCOUNT_PATH || './firebase-service-account.json',
  },

  // Los proveedores se prueban en este orden. Puedes dejar cualquiera sin clave.
  ai: {
    order: (process.env.NEXUS_AI_ORDER || 'groq,openrouter,gemini,ollama').split(',').map(value => value.trim()).filter(Boolean),
    groqKey: process.env.GROQ_API_KEY || '',
    groqModel: process.env.GROQ_MODEL || 'openai/gpt-oss-120b',
    orKey: process.env.OPENROUTER_API_KEY || '',
    orModel: process.env.OPENROUTER_MODEL || 'openrouter/free',
    orSite: process.env.OPENROUTER_SITE || '',
    gemKey: process.env.GEMINI_API_KEY || '',
    gemModel: process.env.GEMINI_MODEL || 'gemini-2.5-flash',
    ollamaEnabled: false,
    ollamaUrl: 'http://127.0.0.1:11434',
    ollamaModel: 'llama3.2:3b',
    timeout: 25000,
    temperature: 0.8,
    tokens: 700,
  },

  weatherKey: process.env.OPENWEATHER_API_KEY || '', // Opcional: OpenWeather
};

const digits = value => String(value || '').replace(/\D/g, '');
config.owner = digits(config.owner);
config.pairing = digits(config.pairing || config.owner);
if (config.owner.length < 8 || /^0+$/.test(config.owner)) throw new Error('Configura NEXUS_OWNER con tu número internacional completo, solo dígitos.');
if (!['qr', 'pairing', 'both'].includes(config.authMode)) throw new Error("config.js: authMode debe ser 'qr', 'pairing' o 'both'.");
if (!Array.isArray(config.ai.order) || config.ai.order.length === 0) throw new Error('config.js: ai.order debe contener al menos un proveedor.');
