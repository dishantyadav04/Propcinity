import { describe, expect, it } from 'vitest';
import { rebuildIntentFromRow } from '@/lib/cloud-sync';

describe('rebuildIntentFromRow', () => {
  it('keeps an open-ended budget open after a JSON round-trip', () => {
    // What localStorage / Supabase actually store: Infinity becomes null in JSON.
    const stored = JSON.parse(
      JSON.stringify({ budget: { min: 100_000_000, max: Infinity, isOpenMax: true } })
    );

    const rebuilt = rebuildIntentFromRow({
      intent_data: stored,
      budget_min: 100_000_000,
      budget_max: null,
    });

    expect(rebuilt.budget).toEqual({ min: 100_000_000, max: null, isOpenMax: true });
  });

  it('recovers isOpenMax from the columns when intent_data lost it', () => {
    const rebuilt = rebuildIntentFromRow({
      intent_data: { city: 'Pune' },
      budget_min: 5_000_000,
      budget_max: null,
    });

    expect(rebuilt.budget).toEqual({ min: 5_000_000, max: 0, isOpenMax: true });
  });

  it('keeps a closed budget closed', () => {
    const rebuilt = rebuildIntentFromRow({
      intent_data: {},
      budget_min: 5_000_000,
      budget_max: 10_000_000,
    });

    expect(rebuilt.budget).toEqual({ min: 5_000_000, max: 10_000_000, isOpenMax: false });
  });

  it('lets a complete intent_data win over the columns', () => {
    const rebuilt = rebuildIntentFromRow({
      intent_data: { city: 'Mumbai', bhkType: ['3BHK'], budget: { min: 1, max: 2, isOpenMax: false } },
      city: 'Pune',
      bhk_types: ['2BHK'],
      budget_min: 9,
      budget_max: 10,
    });

    expect(rebuilt.city).toBe('Mumbai');
    expect(rebuilt.bhkType).toEqual(['3BHK']);
    expect(rebuilt.budget).toEqual({ min: 1, max: 2, isOpenMax: false });
  });
});
