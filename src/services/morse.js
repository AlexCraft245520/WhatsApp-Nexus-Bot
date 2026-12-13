const pairs = {
  A: '.-', B: '-...', C: '-.-.', D: '-..', E: '.', F: '..-.', G: '--.', H: '....', I: '..', J: '.---',
  K: '-.-', L: '.-..', M: '--', N: '-.', O: '---', P: '.--.', Q: '--.-', R: '.-.', S: '...', T: '-',
  U: '..-', V: '...-', W: '.--', X: '-..-', Y: '-.--', Z: '--..',
  '0': '-----', '1': '.----', '2': '..---', '3': '...--', '4': '....-', '5': '.....',
  '6': '-....', '7': '--...', '8': '---..', '9': '----.',
  '.': '.-.-.-', ',': '--..--', '?': '..--..', '!': '-.-.--', ':': '---...', ';': '-.-.-.',
  '=': '-...-', '+': '.-.-.', '-': '-....-', '/': '-..-.', '@': '.--.-.', '(': '-.--.', ')': '-.--.-',
};
const reversePairs = Object.fromEntries(Object.entries(pairs).map(([character, code]) => [code, character]));

export function isMorseSequence(value) {
  const normalized = String(value || '').replace(/[·•]/g, '.').replace(/[−–—]/g, '-').trim();
  return normalized.length > 0 && /^[.\-/\s]+$/.test(normalized);
}

export function encodeMorse(value) {
  const words = String(value || '').trim().toUpperCase().split(/\s+/);
  if (!words[0]) throw new Error('Escribe un texto para codificar.');
  return words.map(word => [...word].map(character => {
    const code = pairs[character];
    if (!code) throw new Error(`El carácter ${character} no tiene código Morse estándar.`);
    return code;
  }).join(' ')).join(' / ');
}

export function decodeMorse(value) {
  const normalized = String(value || '').replace(/[·•]/g, '.').replace(/[−–—]/g, '-').trim();
  if (!isMorseSequence(normalized)) throw new Error('Usa puntos y rayas; separa letras con espacios y palabras con /');
  return normalized.split(/\s*\/\s*/).map(word => word.trim().split(/\s+/).map(code => {
    const character = reversePairs[code];
    if (!character) throw new Error(`Código Morse no reconocido: ${code}`);
    return character;
  }).join('')).join(' ');
}

export function translateMorse(value) {
  return isMorseSequence(value)
    ? { direction: 'decode', text: decodeMorse(value) }
    : { direction: 'encode', text: encodeMorse(value) };
}