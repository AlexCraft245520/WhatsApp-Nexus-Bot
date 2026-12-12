/**
 * NEXUS Assistant — configuración central.
 * Edita este archivo antes de iniciar el bot. No necesitas dotenv ni .env.
 * Mantén privadas las claves API y la cuenta de servicio de Firebase.
 */
export const config = {
  owner: process.env.NEXUS_OWNER || '593997813372', // Número internacional, solo dígitos
  pairing: process.env.NEXUS_PAIRING || process.env.NEXUS_OWNER || '593997813372', // Sin +, (), ni guiones
  pairingCode: process.env.NEXUS_PAIRING_CODE || '', // Opcional: exactamente 8 caracteres alfanuméricos
  authMode: process.env.NEXUS_AUTH_MODE || 'both', // 'qr', 'pairing' o 'both'
  name: 'NEXUS Assistant',
  ownerNameFallback: 'el propietario',
  prefix: '.',
  timezone: 'America/Guayaquil',
  mode: 'all', // 'all' o 'private'

  groups: {
    enabled: true,
    disabledIds: [],
    disabledNames: [],
    metadataCacheMs: 5 * 60 * 1000,
  },

  maintenanceDefault: false,
  inactiveMs: 5 * 60 * 60 * 1000,
  absenceMs: 24 * 60 * 60 * 1000,
  heartbeatMs: 5 * 60 * 60 * 1000,
  storeContent: true,
  logLevel: 'info',
  rateLimit: {
    enabled: true,
    windowMs: 60 * 1000,
    maxMessages: 20,
  },

  // Firebase se activa por defecto; usa FIREBASE_ENABLED=false para desactivarlo.
  // No pongas claves privadas aquí. La cuenta de servicio es un archivo local ignorado.
  firebase: {
    enabled: process.env.FIREBASE_ENABLED !== 'false',
    projectId: process.env.FIREBASE_PROJECT_ID || 'nexus-whatsapp-assistant',
    databaseURL: process.env.FIREBASE_DATABASE_URL || 'https://nexus-whatsapp-assistant-default-rtdb.firebaseio.com',
    serviceAccountPath: process.env.FIREBASE_SERVICE_ACCOUNT_PATH || './firebase-service-account.json',
  },

  // Los proveedores se prueban en este orden. Puedes dejar cualquiera sin clave.
  ai: {
    order: ['groq', 'openrouter', 'gemini', 'ollama'],
    groqKey: '',
    groqModel: 'openai/gpt-oss-120b',
    orKey: '',
    orModel: 'openrouter/free',
    orSite: '',
    gemKey: '',
    gemModel: 'gemini-2.5-flash',
    ollamaEnabled: false,
    ollamaUrl: 'http://127.0.0.1:11434',
    ollamaModel: 'llama3.2:3b',
    timeout: 25000,
    temperature: 0.8,
    tokens: 700,
  },

  weatherKey: '', // Opcional: OpenWeather
};

const digits = value => String(value || '').replace(/\D/g, '');
config.owner = digits(config.owner);
config.pairing = digits(config.pairing || config.owner);
if (config.owner.length < 8) throw new Error('Revisa config.js: owner debe incluir el código de país y el número completo.');
if (!['qr', 'pairing', 'both'].includes(config.authMode)) throw new Error("config.js: authMode debe ser 'qr', 'pairing' o 'both'.");
if (!Array.isArray(config.ai.order) || config.ai.order.length === 0) throw new Error('config.js: ai.order debe contener al menos un proveedor.');
