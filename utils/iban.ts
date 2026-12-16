function computeIbanMod97(numericString: string): number {
  let remainder = 0;
  for (let i = 0; i < numericString.length; i++) {
    remainder = (remainder * 10 + parseInt(numericString[i], 10)) % 97;
  }
  return remainder;
}

/**
 * Convert a Czech bank account number to IBAN format.
 * Accepts formats: "prefix-number/bankCode", "number/bankCode", or a raw CZ IBAN.
 */
export const convertToCZIBAN = (accountStr: string): string | null => {
  if (!accountStr || typeof accountStr !== 'string') return null;
  const cleanStr = accountStr.trim().toUpperCase().replace(/\s/g, '');
  if (/^CZ\d{22}$/.test(cleanStr)) {
    const checkDigits = cleanStr.slice(2, 4);
    const bban = cleanStr.slice(4);
    if (/^0+$/.test(bban)) return null;
    // Validate IBAN mod-97 checksum ("CZ" -> 12 35)
    return computeIbanMod97(`${bban}1235${checkDigits}`) === 1 ? cleanStr : null;
  }
  const match = cleanStr.match(/^(?:(\d{1,6})-)?(\d{1,10})\/(\d{4})$/);
  if (!match) return null;
  const prefix = (match[1] || '').padStart(6, '0');
  const number = match[2].padStart(10, '0');
  const bankCode = match[3].padStart(4, '0');
  if (/^0+$/.test(number) || bankCode === '0000') return null;
  const bban = bankCode + prefix + number;
  const remainder = computeIbanMod97(bban + '123500');
  const checkDigits = (98 - remainder).toString().padStart(2, '0');
  return `CZ${checkDigits}${bban}`;
};

