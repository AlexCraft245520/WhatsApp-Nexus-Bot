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