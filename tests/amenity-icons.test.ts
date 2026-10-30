import { describe, expect, it } from 'vitest';
import { Dumbbell, Sparkles, Waves, Trees, Shield } from 'lucide-react';
import { getAmenityIcon, getAmenityName } from '@/lib/amenity-icons';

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

describe('getAmenityIcon', () => {
  it('maps common amenities to a fitting icon', () => {
    expect(getAmenityIcon('Gym')).toBe(Dumbbell);
    expect(getAmenityIcon('Swimming Pool')).toBe(Waves);
    expect(getAmenityIcon('Landscaped Garden')).toBe(Trees);
    expect(getAmenityIcon('24x7 Security')).toBe(Shield);
  });

  it('prefers the specific rule when names overlap', () => {
    expect(getAmenityIcon('Swimming Pool')).toBe(Waves);
    expect(getAmenityIcon('Home Automation')).not.toBe(getAmenityIcon('Home'));
  });

  it('ignores a legacy emoji prefix', () => {
    expect(getAmenityIcon('💪::Gym')).toBe(Dumbbell);
  });

  it('falls back to a neutral icon for unknown amenities', () => {
    expect(getAmenityIcon('Vitrified Tiles')).toBe(Sparkles);
    expect(getAmenityIcon('')).toBe(Sparkles);
  });
});
