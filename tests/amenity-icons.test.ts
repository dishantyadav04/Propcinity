import { describe, expect, it } from 'vitest';
import {
  AMENITY_ICONS,
  LEGACY_EMOJI_ICON,
  amenityIconLabel,
  iconFromName,
  resolveAmenityIcon,
  stripAmenityPrefix,
} from '@/lib/amenity-icons';

describe('resolveAmenityIcon', () => {
  it('uses word boundaries so "Indoor"/"Outdoor" do not match "door"', () => {
    expect(resolveAmenityIcon('Indoor Games Room').key).toBe('gamepad2');
    expect(resolveAmenityIcon('Outdoor Seating').key).toBe('armchair');
  });

  it('separates pool table from swimming pool', () => {
    expect(resolveAmenityIcon('Pool Table').key).toBe('dices');
    expect(resolveAmenityIcon('Swimming Pool').key).toBe('waves');
  });

  it('matches common Indian residential amenities', () => {
    expect(resolveAmenityIcon('IT park proximity').key).toBe('briefcase');
    expect(resolveAmenityIcon('Cycling Track').key).toBe('bike');
    expect(resolveAmenityIcon('Visitor Parking').key).toBe('car');
    expect(resolveAmenityIcon('Rainwater Harvesting').key).toBe('droplets');
    expect(resolveAmenityIcon('EV Charging Point').key).toBe('plug-zap');
  });

  it('trusts the name over a legacy emoji prefix', () => {
    expect(resolveAmenityIcon('📹::Indoor Games Room').key).toBe('gamepad2');
  });

  it('always respects a new icon-key prefix', () => {
    expect(resolveAmenityIcon('dumbbell::Anything').key).toBe('dumbbell');
    expect(resolveAmenityIcon('dumbbell::Anything').name).toBe('Anything');
  });

  it('falls back to the stored legacy emoji, then Sparkles', () => {
    expect(resolveAmenityIcon('✨::Totally Unknown Thing').key).toBe('sparkles');
    expect(resolveAmenityIcon('🔥::Totally Unknown Thing').key).toBe('flame');
  });

  it('strips the prefix for display', () => {
    expect(resolveAmenityIcon('💪::Gym').name).toBe('Gym');
    expect(stripAmenityPrefix('💪::Gym')).toBe('Gym');
    expect(stripAmenityPrefix('  Clubhouse  ')).toBe('Clubhouse');
  });

  it('keeps separators that appear inside the name', () => {
    expect(resolveAmenityIcon('video::Video Door::Main Gate').name).toBe('Video Door::Main Gate');
  });
});

describe('icon tables', () => {
  it('maps every legacy emoji to a real icon key', () => {
    for (const key of Object.values(LEGACY_EMOJI_ICON)) {
      expect(AMENITY_ICONS[key]).toBeTruthy();
    }
  });

  it('never returns a key that is missing from AMENITY_ICONS', () => {
    const samples = ['Gym', 'Indoor Games Room', 'Outdoor Seating', 'Totally Unknown Thing'];
    for (const sample of samples) {
      expect(AMENITY_ICONS[iconFromName(sample) ?? 'sparkles']).toBeTruthy();
    }
  });

  it('humanises icon keys for the admin picker', () => {
    expect(amenityIconLabel('arrow-up-down')).toBe('Arrow Up Down');
    expect(amenityIconLabel('sparkles')).toBe('Sparkles');
  });
});
