export function shouldDisplayQr(authMode, alreadyDisplayed) {
  return !alreadyDisplayed && ['qr', 'both'].includes(authMode);
}

export function normalizePairingNumber(value) {
  return String(value || '').replace(/\D/g, '');
}

export function isValidPairingNumber(value) {
  const number = normalizePairingNumber(value);
  return /^\d{8,15}$/.test(number) && !/^0+$/.test(number);
}

export function getBrowserIdentity(authMode, version) {
  const platform = ['pairing', 'both'].includes(authMode) ? 'Mac OS' : 'NEXUS Assistant';
  return [platform, 'Chrome', version];
}

export function getReconnectDelay(statusCode, attempts) {
  const baseDelay = statusCode === 515 ? 1500 : 5000;
  return Math.min(baseDelay * (2 ** Math.min(attempts - 1, 4)), 60000);
}