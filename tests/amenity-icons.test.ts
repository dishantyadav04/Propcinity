import { describe, expect, it } from 'vitest';
import { AMENITY_ICONS, getAmenityIcon, getAmenityIconKey, getAmenityName } from '@/lib/amenity-icons';

describe('getAmenityName', () => {
  it('strips the legacy emoji:: prefix', () => {
    expect(getAmenityName('💪::Gym')).toBe('Gym');
    expect(getAmenityName('🌳::Landscaped Garden')).toBe('Landscaped Garden');
  });

  it('leaves names without a prefix untouched', () => {
    expect(getAmenityName('Swimming Pool')).toBe('Swimming Pool');
    expect(getAmenityName('  Clubhouse  ')).toBe('Clubhouse');
  });

  it('keeps separators that appear inside the name', () => {
    expect(getAmenityName('📹::Video Door::Main Gate')).toBe('Video Door::Main Gate');
  });
});

describe('getAmenityIconKey', () => {
  it('maps common amenities to a fitting icon', () => {
    expect(getAmenityIconKey('Gym')).toBe('dumbbell');
    expect(getAmenityIconKey('Swimming Pool')).toBe('waves');
    expect(getAmenityIconKey('Landscaped Garden')).toBe('trees');
    expect(getAmenityIconKey('24x7 Security')).toBe('shield');
  });

  it('prefers the specific rule when names overlap', () => {
    expect(getAmenityIconKey('Swimming Pool')).toBe('waves');
    expect(getAmenityIconKey('Home Automation')).toBe('cpu');
    expect(getAmenityIconKey('Home')).toBe('home');
  });

  it('ignores a legacy emoji prefix', () => {
    expect(getAmenityIconKey('💪::Gym')).toBe('dumbbell');
  });

  it('falls back to a neutral icon for unknown amenities', () => {
    expect(getAmenityIconKey('Vitrified Tiles')).toBe('sparkles');
    expect(getAmenityIconKey('')).toBe('sparkles');
  });
});

describe('AMENITY_ICONS', () => {
  it('resolves every key to a renderable icon', () => {
    expect(AMENITY_ICONS.sparkles).toBeTruthy();
    expect(getAmenityIcon('Gym')).toBe(AMENITY_ICONS.dumbbell);
  });
});
