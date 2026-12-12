import pino from 'pino';
import fs from 'node:fs';
import { config } from '../../config.js';
fs.mkdirSync('./logs', { recursive: true });
export const log = pino({ level: config.logLevel || 'info' }, pino.destination('./logs/nexus.log'));
export const say = (...args) => { console.log(new Date().toISOString(), '✨', ...args); log.info({ message: args.join(' ') }); };
export const warn = (...args) => { console.warn(new Date().toISOString(), '⚠️', ...args); log.warn({ message: args.join(' ') }); };
export const error = (...args) => { console.error(new Date().toISOString(), '🚨', ...args); log.error({ message: args.join(' ') }); };
