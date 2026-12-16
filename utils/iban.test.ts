import { describe, it, expect } from 'vitest';
import { convertToCZIBAN } from './iban';

describe('convertToCZIBAN', () => {
  it('returns null for empty or invalid account strings', () => {
    expect(convertToCZIBAN('')).toBeNull();
    expect(convertToCZIBAN('not-an-account')).toBeNull();
    expect(convertToCZIBAN('123/123')).toBeNull();
    expect(convertToCZIBAN('XCZ6508000000192000145399')).toBeNull();
    expect(convertToCZIBAN('CZ6508000000192000145399Y')).toBeNull();
    expect(convertToCZIBAN('abc123/0100')).toBeNull();
    expect(convertToCZIBAN('123/0100xyz')).toBeNull();
  });

  it('returns valid CZ IBAN unchanged and strips whitespace', () => {
    expect(convertToCZIBAN('CZ6508000000192000145399')).toBe('CZ6508000000192000145399');
    expect(convertToCZIBAN('CZ65 0800 0000 1920 0014 5399')).toBe('CZ6508000000192000145399');
  });

  it('calculates exact Czech IBAN with prefix and without prefix', () => {
    expect(convertToCZIBAN('19-2000145399/0800')).toBe('CZ6508000000192000145399');
    expect(convertToCZIBAN('123456789/0100')).toBe('CZ1801000000000123456789');
    // Check single-digit checkDigits padding (09 -> "09")
    expect(convertToCZIBAN('7/0100')).toBe('CZ0901000000000000000007');
    // Whitespace normalization
    expect(convertToCZIBAN('19 - 2000145399 / 0800')).toBe('CZ6508000000192000145399');
  });
});
