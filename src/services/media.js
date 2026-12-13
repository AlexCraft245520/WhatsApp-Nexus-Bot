import { downloadContentFromMessage, normalizeMessageContent } from '@whiskeysockets/baileys';

const mediaTypes = {
  imageMessage: { downloadType: 'image', label: 'imagen' },
  videoMessage: { downloadType: 'video', label: 'video' },
  audioMessage: { downloadType: 'audio', label: 'audio' },
  documentMessage: { downloadType: 'document', label: 'documento' },
  stickerMessage: { downloadType: 'sticker', label: 'sticker' },
};

const supportedMimeTypes = new Set([
  'image/jpeg', 'image/png', 'image/webp', 'image/gif',
  'video/mp4', 'video/webm',
  'audio/ogg', 'audio/mpeg', 'audio/mp4', 'audio/aac', 'audio/wav', 'audio/webm', 'audio/flac',
  'application/pdf', 'text/plain',
]);

function numericValue(value) {
  if (value && typeof value.toNumber === 'function') return value.toNumber();
  return Number(value || 0);
}

function descriptorFromContent(content) {
  const audioSticker = content?.audioStickerMessage?.message?.stickerMessage;
  if (audioSticker?.audioMessage) {
    return {
      label: 'sticker con audio',
      mimeType: 'application/x-whatsapp-audio-sticker',
      size: numericValue(audioSticker.fileLength) + numericValue(audioSticker.audioMessage.fileLength),
      seconds: numericValue(audioSticker.audioMessage.seconds),
      parts: [
        { content: audioSticker, downloadType: 'sticker', mimeType: 'image/webp', size: numericValue(audioSticker.fileLength) },
        { content: audioSticker.audioMessage, downloadType: 'audio', mimeType: String(audioSticker.audioMessage.mimetype || 'audio/ogg').split(';')[0].trim().toLowerCase(), size: numericValue(audioSticker.audioMessage.fileLength) },
      ],
    };
  }
  for (const [field, type] of Object.entries(mediaTypes)) {
    const item = content?.[field];
    if (!item) continue;
    const mimeType = String(item.mimetype || (field === 'stickerMessage' ? 'image/webp' : '')).split(';')[0].trim().toLowerCase();
    return {
      content: item,
      downloadType: type.downloadType,
      label: type.label,
      mimeType,
      size: numericValue(item.fileLength),
      seconds: numericValue(item.seconds),
    };
  }
  return null;
}

export function findMediaDescriptor(message) {
  const content = normalizeMessageContent(message?.message);
  const direct = descriptorFromContent(content);
  if (direct) return direct;
  const quoted = content?.extendedTextMessage?.contextInfo?.quotedMessage
    || content?.imageMessage?.contextInfo?.quotedMessage
    || content?.videoMessage?.contextInfo?.quotedMessage;
  return descriptorFromContent(normalizeMessageContent(quoted));
}

export function validateMediaDescriptor(media, { maxBytes, maxVideoSeconds }) {
  if (!media) return { ok: false, reason: 'No encontré imagen, audio, video, sticker o documento compatible.' };
  const parts = media.parts || [media];
  const unsupportedPart = parts.find(part => !supportedMimeTypes.has(part.mimeType));
  if (unsupportedPart) {
    return { ok: false, reason: `El formato ${unsupportedPart.mimeType || 'desconocido'} no es compatible. Usa imagen JPEG/PNG/WebP/GIF, video MP4/WebM, audio OGG/MP3/WAV, PDF o texto.` };
  }
  if (media.size > maxBytes) return { ok: false, reason: `El archivo excede el límite de ${Math.floor(maxBytes / 1024 / 1024)} MB.` };
  if ((media.downloadType === 'video' || media.label === 'sticker con audio') && media.seconds > maxVideoSeconds) {
    return { ok: false, reason: `El video dura ${media.seconds} s; el máximo es ${maxVideoSeconds} s.` };
  }
  return { ok: true };
}

export async function downloadMediaBuffers(media, maxBytes) {
  const parts = media.parts || [media];
  const chunks = [];
  let size = 0;
  const downloaded = [];
  for (const part of parts) {
    const stream = await downloadContentFromMessage(part.content, part.downloadType);
    const partChunks = [];
    let partSize = 0;
    for await (const chunk of stream) {
      size += chunk.length;
      partSize += chunk.length;
      if (size > maxBytes) throw new Error('MEDIA_TOO_LARGE');
      partChunks.push(chunk);
    }
    if (!partSize) throw new Error('EMPTY_MEDIA');
    downloaded.push({ mimeType: part.mimeType || media.mimeType, buffer: Buffer.concat(partChunks, partSize) });
  }
  if (!size) throw new Error('EMPTY_MEDIA');
  return downloaded;
}

export async function downloadMediaBuffer(media, maxBytes) {
  const [first] = await downloadMediaBuffers(media, maxBytes);
  return first.buffer;
}