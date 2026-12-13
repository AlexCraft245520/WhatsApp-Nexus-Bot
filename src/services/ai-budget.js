import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { config } from '../../config.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const budgetPath = path.join(root, 'data', 'nexus-ai-usage.json');
const dayFor = timestamp => new Date(timestamp).toISOString().slice(0, 10);
const senderKey = sender => crypto.createHash('sha256').update(String(sender)).digest('hex').slice(0, 24);

function saveState(state) {
  try {
    const temporaryPath = `${budgetPath}.tmp`;
    fs.writeFileSync(temporaryPath, JSON.stringify(state), { mode: 0o600 });
    fs.renameSync(temporaryPath, budgetPath);
    return true;
  } catch (error) {
    console.error('No se pudo persistir el límite diario de IA:', error.message);
    return false;
  }
}

function loadState() {
  try {
    return JSON.parse(fs.readFileSync(budgetPath, 'utf8'));
  } catch {
    return { day: dayFor(Date.now()), total: 0, senders: {} };
  }
}

export function createDailyBudget({ totalLimit, perSenderLimit, initialState, persist }) {
  let state = initialState || { day: dayFor(Date.now()), total: 0, senders: {} };

  return function consume(sender, timestamp = Date.now()) {
    const day = dayFor(timestamp);
    if (state.day !== day) state = { day, total: 0, senders: {} };
    const id = senderKey(sender);
    const senderCount = state.senders[id] || 0;
    if (state.total >= totalLimit) return { allowed: false, reason: 'global' };
    if (senderCount >= perSenderLimit) return { allowed: false, reason: 'sender' };

    const next = {
      day,
      total: state.total + 1,
      senders: { ...state.senders, [id]: senderCount + 1 },
    };
    if (!persist(next)) return { allowed: false, reason: 'storage' };
    state = next;
    return { allowed: true, remaining: totalLimit - state.total };
  };
}

const consume = createDailyBudget({
  totalLimit: config.ai.dailyLimit,
  perSenderLimit: config.ai.dailyUserLimit,
  initialState: loadState(),
  persist: saveState,
});

export const consumeAiBudget = sender => consume(sender);