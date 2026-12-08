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

  it('defaults all consulting and advisor platform flags to false when unset', () => {
    const flags = getFeatureFlags({})
    const expectedKeys: FeatureFlagKey[] = [
      'consulting_shell',
      'decision_profile',
      'shortlist',
      'decision_room',
      'case_file',
      'advisor_platform',
      'verification',
      'tracking',
      'nearby_works_alerts',
      'after_sale_hub',
    ]
    for (const key of expectedKeys) {
      expect(flags[key]).toBe(false)
      expect(isFeatureEnabled(key, {})).toBe(false)
    }
  })

  it('enables flags when set to true or 1 and disables when false or 0', () => {
    const env = {
      [FEATURE_FLAG_ENV_KEYS.consulting_shell]: 'true',
      [FEATURE_FLAG_ENV_KEYS.decision_profile]: '1',
      [FEATURE_FLAG_ENV_KEYS.shortlist]: 'false',
      [FEATURE_FLAG_ENV_KEYS.advisor_platform]: '0',
      [FEATURE_FLAG_ENV_KEYS.verification]: 'invalid',
    }
    const flags = getFeatureFlags(env)
    expect(flags.consulting_shell).toBe(true)
    expect(flags.decision_profile).toBe(true)
    expect(flags.shortlist).toBe(false)
    expect(flags.advisor_platform).toBe(false)
    expect(flags.verification).toBe(false)
  })
})
