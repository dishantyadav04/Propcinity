import { describe, expect, it } from 'vitest';
import { DEFAULT_CITY, displayCity, normalizeCity, sameCity } from '@/lib/cities';

describe('normalizeCity', () => {
  it('trims and lowercases', () => {
    expect(normalizeCity('  PuNe ')).toBe('pune');
    expect(normalizeCity(null)).toBe('');
  });
});

describe('sameCity', () => {
  it('compares case- and whitespace-insensitively', () => {
    expect(sameCity('Pune', 'pune')).toBe(true);
    expect(sameCity(' Mumbai ', 'MUMBAI')).toBe(true);
  });

  it('treats a missing value as the default city', () => {
    expect(sameCity(undefined, 'Pune')).toBe(true);
    expect(sameCity('Pune', undefined)).toBe(true);
    expect(sameCity(undefined, undefined)).toBe(true);
  });

  it('rejects different cities', () => {
    expect(sameCity('Pune', 'Mumbai')).toBe(false);
  });

  it('keeps the fallback in one place', () => {
    expect(DEFAULT_CITY).toBe('pune');
  });
});

describe('displayCity', () => {
  it('capitalises for copy', () => {
    expect(displayCity('pune')).toBe('Pune');
    expect(displayCity('MUMBAI')).toBe('MUMBAI');
    expect(displayCity(undefined)).toBe('Pune');
  });
});
