import { describe, it, expect } from 'vitest'
import {
  SHOW_BUILDER_SCORE,
  getFeatureFlags,
  isFeatureEnabled,
  FEATURE_FLAG_ENV_KEYS,
  type FeatureFlagKey,
} from '@/lib/feature-flags'

describe('feature flags', () => {
  it('preserves SHOW_BUILDER_SCORE as false by default', () => {
    expect(SHOW_BUILDER_SCORE).toBe(false)
  })

  it('defaults core consulting flags to true and optional post-handover flags to false', () => {
    const flags = getFeatureFlags({})
    const enabledByDefault: FeatureFlagKey[] = [
      'consulting_shell',
      'decision_profile',
      'shortlist',
      'decision_room',
      'case_file',
      'advisor_platform',
      'verification',
      'tracking',
    ]
    const disabledByDefault: FeatureFlagKey[] = [
      'nearby_works_alerts',
      'after_sale_hub',
    ]
    for (const key of enabledByDefault) {
      expect(flags[key]).toBe(true)
      expect(isFeatureEnabled(key, {})).toBe(true)
    }
    for (const key of disabledByDefault) {
      expect(flags[key]).toBe(false)
      expect(isFeatureEnabled(key, {})).toBe(false)
    }
  })

  it('allows overriding any flag via true/1 or false/0 env vars', () => {
    const env = {
      [FEATURE_FLAG_ENV_KEYS.consulting_shell]: 'false',
      [FEATURE_FLAG_ENV_KEYS.decision_profile]: '0',
      [FEATURE_FLAG_ENV_KEYS.shortlist]: 'true',
      [FEATURE_FLAG_ENV_KEYS.nearby_works_alerts]: '1',
      [FEATURE_FLAG_ENV_KEYS.after_sale_hub]: 'invalid',
    }
    const flags = getFeatureFlags(env)
    expect(flags.consulting_shell).toBe(false)
    expect(flags.decision_profile).toBe(false)
    expect(flags.shortlist).toBe(true)
    expect(flags.nearby_works_alerts).toBe(true)
    expect(flags.after_sale_hub).toBe(false)
  })
})
