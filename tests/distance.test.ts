import { describe, expect, it } from 'vitest';
import { formatDistance, parseDistanceM } from '@/lib/distance';

describe('parseDistanceM', () => {
  it('parses kilometres regardless of case or spacing', () => {
    expect(parseDistanceM('1.5km')).toBe(1500);
    expect(parseDistanceM('2.4Km')).toBe(2400);
    expect(parseDistanceM('1 km')).toBe(1000);
  });

  it('parses metres regardless of case', () => {
    expect(parseDistanceM('800M')).toBe(800);
  });

  it('returns null for unparseable values', () => {
    expect(parseDistanceM('abc')).toBeNull();
  });
});

describe('formatDistance', () => {
  it('keeps metres below 1 km', () => {
    expect(formatDistance(800)).toBe('800 m');
  });

  it('formats whole and fractional kilometres without trailing zeros', () => {
    expect(formatDistance(1000)).toBe('1 km');
    expect(formatDistance(1060)).toBe('1.06 km');
    expect(formatDistance(1500)).toBe('1.5 km');
  });
});
