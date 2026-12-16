import { describe, it, expect } from 'vitest';
import { convertToCZIBAN } from './iban';

describe('convertToCZIBAN', () => {
  it('returns null for empty or non-string input', () => {
    expect(convertToCZIBAN('')).toBeNull();
    expect(convertToCZIBAN('   ')).toBeNull();
    expect(convertToCZIBAN(null as any)).toBeNull();
  });

  it('normalizes lowercase and whitespace on valid CZ IBAN', () => {
    expect(convertToCZIBAN('  cz65 0800 0000 1920 0014 5399  ')).toBe('CZ6508000000192000145399');
  });

  it('rejects pre-formatted CZ IBAN with invalid mod-97 checksum', () => {
    expect(convertToCZIBAN('CZ0008000000192000145399')).toBeNull();
    expect(convertToCZIBAN('CZ9908000000192000145399')).toBeNull();
  });

  it('rejects all-zero account numbers and bank codes', () => {
    expect(convertToCZIBAN('0000000000/0000')).toBeNull();
    expect(convertToCZIBAN('0/0100')).toBeNull();
    expect(convertToCZIBAN('123456/0000')).toBeNull();
    expect(convertToCZIBAN('CZ2800000000000000000000')).toBeNull();
  });

  it('converts valid Czech account formats into valid mod-97 IBANs', () => {
    const iban1 = convertToCZIBAN('19-2000145399/0800');
    expect(iban1).toBe('CZ6508000000192000145399');
    expect(convertToCZIBAN(iban1!)).toBe(iban1);

    const iban2 = convertToCZIBAN('123456789/0100');
    expect(iban2).toMatch(/^CZ\d{2}01000000000123456789$/);
    expect(convertToCZIBAN(iban2!)).toBe(iban2);
  });
});
